import { MatIconModule } from '@angular/material/icon';
import { Component, OnInit, OnDestroy, ViewChild, ElementRef, AfterViewChecked, HostListener } from '@angular/core';
import { AiService, WeeklyReport, GoalProgress, Conversation } from '../../services/ai.service';
import { AuthService } from '../../services/auth.service';
import { LlmService, LlmState } from '../../services/llm.service';
import { PaymentService, SubscriptionStatus } from '../../services/payment.service';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { User } from '@angular/fire/auth';
import { Subscription, filter, switchMap } from 'rxjs';
import { NotifyService } from '../../services/notify.service';
import { MatDialog } from '@angular/material/dialog';
import { A11yModule } from '@angular/cdk/a11y';

@Component({
  selector: 'app-ai-chat',
  standalone: true,
  imports: [CommonModule, FormsModule, DatePipe, RouterModule, MatIconModule, A11yModule],
  templateUrl: './ai-chat.html',
  styleUrls: ['./ai-chat.scss']
})
export class AiChatComponent implements OnInit, OnDestroy, AfterViewChecked {
  @ViewChild('messagesContainer') private messagesContainer!: ElementRef;
  @ViewChild('historyToggle') private historyToggle?: ElementRef<HTMLButtonElement>;
  @ViewChild('historyClose') private historyClose?: ElementRef<HTMLButtonElement>;
  currentUser: User | null = null;
  userId = '';
  message = '';
  isLoading = false;
  savedEntries: string[] = [];
  sendError = '';
  private userSubscription?: Subscription;
  private conversationsSubscription?: Subscription;
  private activeConvSubscription?: Subscription;
  private llmSubscription?: Subscription;
  private messagesSubscription?: Subscription;
  private lastMessageCount = 0;

  showHistory = false;

  // Voliteľný jazykový model v zariadení
  llmState: LlmState = { status: 'off', progress: 0, detail: '' };
  showLlmInfo = false;

  // Rýchle návrhy pre prázdny chat
  readonly quickPrompts = [
    'Koľko mi dnes ostáva kalórií?',
    'Čo si mám dať na večeru?',
    'Jedálniček na týždeň',
    'Zostav mi tréningový plán',
    'Ako sa mi darilo tento týždeň?',
    'Čo všetko vieš?'
  ];

  // Conversations
  conversations: Conversation[] = [];
  activeConversationId: string | null = null;

  // Insights panel
  showInsights = false;
  activeTab: 'recommendations' | 'weekly' | 'goals' = 'recommendations';
  loadingInsights = false;

  recommendations: string[] = [];
  weeklyReport: WeeklyReport | null = null;
  goalProgress: GoalProgress | null = null;

  // Premium / limity správ (aktívne len keď sú zapnuté platby)
  readonly FREE_DAILY_LIMIT = 10;
  isPremium = true;
  messagesUsedToday = 0;
  subscription: SubscriptionStatus | null = null;

  constructor(
    public aiService: AiService,
    private authService: AuthService,
    public llm: LlmService,
    private paymentService: PaymentService,
    private notify: NotifyService,
    private dialog: MatDialog
  ) { }

  private scrollToBottom(): void {
    try {
      if (this.messagesContainer) {
        const el = this.messagesContainer.nativeElement;
        el.scrollTop = el.scrollHeight;
      }
    } catch (err) { }
  }

  /** Engine píše jednoduchý markdown: **tučné**, • odrážky a emoji. Emoji trénera nezobrazujeme, ikony kreslí appka. Čo napísal človek, ostáva celé. */
  formatMessage(content: string, own = false): string {
    if (!content) return '';
    return (own ? content : this.plain(content, false))
      .replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/^[•*]\s*/gm, '<span class="bullet">•</span> ')
      // číslo sa neodtrhne od jednotky na koniec riadka
      .replace(/(\d) (kcal|kg|cm|min|ml|ks|g|l|h)\b/g, '$1\u00a0$2')
      .replace(/\n/g, '<br>');
  }

  /** Text bez emoji, prípadne aj bez hviezdičiek (náhľad v zozname konverzácií). */
  plain(content: string, stripMarks = true): string {
    const text = (content || '').replace(/[\p{Extended_Pictographic}\uFE0F\u200D]+ ?/gu, '');
    return stripMarks ? text.replace(/\*\*?/g, '') : text;
  }

  /** Názov konverzácie: správa len z emoji by inak ostala prázdna. */
  title(content: string): string {
    return this.plain(content).trim() || content;
  }

  ngAfterViewChecked(): void {
    // Skroluj len keď pribudla správa – inak by sa nedalo čítať históriu
    if (this.pendingScroll) {
      this.pendingScroll = false;
      this.scrollToBottom();
    }
  }
  private pendingScroll = false;

  ngOnInit(): void {
    this.llmSubscription = this.llm.state$.subscribe(state => this.llmState = state);
    // Ak si používateľ model už raz zapol, načítaj ho z cache prehliadača
    if (this.llm.wasEnabled() && this.llm.isSupported()) {
      this.llm.enable();
    }

    this.messagesSubscription = this.aiService.messages$.subscribe(messages => {
      if (messages.length !== this.lastMessageCount) {
        this.lastMessageCount = messages.length;
        this.pendingScroll = true;
      }
    });

    // Subscribe to conversations list
    this.conversationsSubscription = this.aiService.conversations$.subscribe(convs => {
      this.conversations = convs;
    });

    // Subscribe to active conversation ID
    this.activeConvSubscription = this.aiService.activeConversationId$.subscribe(id => {
      this.activeConversationId = id;
    });

    this.userSubscription = this.authService.getCurrentUser().subscribe(user => {
      this.currentUser = user;
      this.userId = user?.uid || '';
      if (this.userId) {
        this.aiService.loadConversations(this.userId);
        this.loadSubscriptionStatus();
        this.loadDailyMessageCount();
      }
    });
  }

  // === PREMIUM FUNKCIE ===

  loadSubscriptionStatus(): void {
    if (!this.userId) return;
    this.paymentService.getPaymentStatus(this.userId).subscribe({
      next: (response) => {
        this.subscription = response.subscription;
        this.isPremium = this.paymentService.hasPaidPlan(response.subscription);
      },
      error: () => {
        this.isPremium = !this.paymentService.enabled;
      }
    });
  }

  loadDailyMessageCount(): void {
    const today = new Date().toISOString().split('T')[0];
    const storageKey = `ai_messages_${this.userId}_${today}`;
    const stored = localStorage.getItem(storageKey);
    this.messagesUsedToday = stored ? parseInt(stored, 10) : 0;
  }

  incrementMessageCount(): void {
    const today = new Date().toISOString().split('T')[0];
    const storageKey = `ai_messages_${this.userId}_${today}`;
    this.messagesUsedToday++;
    localStorage.setItem(storageKey, this.messagesUsedToday.toString());
  }

  get remainingMessages(): number {
    if (this.isPremium) return Infinity;
    return Math.max(0, this.FREE_DAILY_LIMIT - this.messagesUsedToday);
  }

  get canSendMessage(): boolean {
    return this.isPremium || this.messagesUsedToday < this.FREE_DAILY_LIMIT;
  }

  ngOnDestroy(): void {
    this.userSubscription?.unsubscribe();
    this.conversationsSubscription?.unsubscribe();
    this.activeConvSubscription?.unsubscribe();
    this.llmSubscription?.unsubscribe();
    this.messagesSubscription?.unsubscribe();
  }

  // === MODEL V ZARIADENÍ ===

  toggleLlm(): void {
    if (this.llmState.status === 'ready' || this.llmState.status === 'loading') {
      this.llm.disable();
    } else {
      this.llm.enable();
    }
  }

  usePrompt(prompt: string): void {
    if (this.isLoading) return;
    this.message = prompt;
    this.sendMessage();
  }

  sendMessage(): void {
    if (!this.message.trim() || !this.userId || this.isLoading) return;

    // Kontrola limitu správ (len pri zapnutých platbách)
    if (!this.canSendMessage) {
      return; // UI zobrazí upgrade banner
    }

    this.isLoading = true;
    this.savedEntries = [];
    this.sendError = '';
    const text = this.message.trim();
    this.message = '';

    this.aiService.sendMessage(this.userId, text).subscribe({
      next: (response) => {
        this.incrementMessageCount();
        if (response.saved_entries && response.saved_entries.length > 0) {
          this.savedEntries = response.saved_entries;
          setTimeout(() => { if (this.showInsights) this.refreshCurrentTab(); }, 1000);
          setTimeout(() => { this.savedEntries = []; }, 5000);
        }
        this.pendingScroll = true;
      },
      error: () => {
        this.isLoading = false;
        // čo medzitým napísal, sa neprepíše
        if (!this.message.trim()) this.message = text;
        this.sendError = 'Správu sa nepodarilo spracovať. Skontroluj pripojenie a skús to znova.';
        setTimeout(() => this.sendError = '', 6000);
      },
      complete: () => this.isLoading = false
    });
  }

  clearChat(): void {
    if (!this.activeConversationId) return;
    this.deleteAfterConfirm(this.activeConversationId);
  }

  // === CONVERSATION MANAGEMENT ===

  onNewConversation(): void {
    if (!this.userId) return;
    this.savedEntries = [];
    this.aiService.newConversation(this.userId);
    this.closeHistory();
  }

  openHistory(): void {
    this.showHistory = true;
    // fokus sa dá presunúť, až keď panel prestane byť skrytý, a to môže trvať niekoľko snímok
    const button = this.historyClose?.nativeElement;
    const focus = (tries: number) => {
      button?.focus();
      if (tries && this.showHistory && document.activeElement !== button) setTimeout(() => focus(tries - 1), 30);
    };
    setTimeout(() => focus(10));
  }

  /** Panel je vysúvací len na mobile, na počítači stojí vedľa rozhovoru stále. */
  closeHistory(): void {
    if (!this.showHistory) return;
    this.showHistory = false;
    this.historyToggle?.nativeElement.focus();
  }

  /** Esc v otázke „Vymazať?“ zavrie len otázku, nie aj zoznam pod ňou. */
  @HostListener('document:keydown.escape', ['$event'])
  onEscape(event: Event): void {
    if (!event.defaultPrevented && !this.dialog.openDialogs.length) this.closeHistory();
  }

  onConversationSelect(conversationId: string): void {
    if (!this.userId) return;
    if (conversationId !== this.activeConversationId) this.aiService.switchConversation(this.userId, conversationId);
    // Na mobile zavrieme sidebar
    this.closeHistory();
  }

  onDeleteConversation(event: Event, conversationId: string): void {
    event.stopPropagation();
    if (!this.userId) return;
    this.deleteAfterConfirm(conversationId);
  }

  private deleteAfterConfirm(conversationId: string): void {
    this.notify.confirm({ title: 'Vymazať túto konverzáciu?', text: 'Zapísané jedlá a tréningy ostanú v denníku.', action: 'Vymazať' }).pipe(
      filter(yes => yes),
      switchMap(() => this.aiService.deleteConversation(this.userId, conversationId))
    ).subscribe({
      next: () => { this.savedEntries = []; },
      error: () => this.notify.error('Konverzáciu sa nepodarilo vymazať. Skús to znova.')
    });
  }

  toggleInsights(): void {
    this.showInsights = !this.showInsights;
    if (this.showInsights && !this.recommendations.length) {
      this.loadRecommendations();
    }
  }

  refreshCurrentTab(): void {
    if (this.activeTab === 'recommendations') this.loadRecommendations();
    else if (this.activeTab === 'weekly') this.loadWeeklyReport();
    else if (this.activeTab === 'goals') this.loadGoalProgress();
  }

  loadRecommendations(): void {
    if (!this.userId) return;
    this.loadingInsights = true;
    this.aiService.getPersonalizedRecommendations(this.userId).subscribe({
      next: (res) => { this.recommendations = res.recommendations; this.loadingInsights = false; },
      error: () => this.loadingInsights = false
    });
  }

  loadWeeklyReport(): void {
    if (!this.userId) return;
    this.loadingInsights = true;
    this.aiService.getWeeklyReport(this.userId).subscribe({
      next: (res) => { this.weeklyReport = res.report; this.loadingInsights = false; },
      error: () => this.loadingInsights = false
    });
  }

  loadGoalProgress(): void {
    if (!this.userId) return;
    this.loadingInsights = true;
    this.aiService.getGoalProgress(this.userId).subscribe({
      next: (res) => { this.goalProgress = res; this.loadingInsights = false; },
      error: () => this.loadingInsights = false
    });
  }
}
