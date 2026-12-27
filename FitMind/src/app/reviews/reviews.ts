import { NotifyService } from '../services/notify.service';
import { AuthService } from '../services/auth.service';
import { isDemo } from '../demo/demo-mode';
import { RouterLink } from '@angular/router';
import { Component, inject } from '@angular/core';
import { Observable, catchError, of } from 'rxjs';
import { Review } from '../models/review.interface';
import { ReviewsService } from '../services/review.service';
import { CommonModule } from '@angular/common';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from "@angular/material/icon";
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Timestamp } from '@angular/fire/firestore';
import { MatInputModule } from '@angular/material/input';

@Component({
  selector: 'app-reviews',
  standalone: true,
  imports: [
    CommonModule, 
    MatCardModule, 
    MatIconModule, 
    ReactiveFormsModule, 
    MatInputModule,
    RouterLink
  ],
  templateUrl: './reviews.html',
  styleUrls: ['./reviews.scss']
})
export class Reviews {
  // Použitie inject() je v novom Angulari modernejšie
  private reviewsService = inject(ReviewsService);
  private fb = inject(FormBuilder);
  private notify = inject(NotifyService);

  readonly isDemo = isDemo;
  /** Recenziu smie pridať len prihlásený, ostatným sa to povie vopred. */
  readonly user$ = inject(AuthService).getCurrentUser();
  loadFailed = false;
  reviews$: Observable<Review[]>;
  reviewForm: FormGroup;
  
  showForm = false;
  isSubmitting = false;
  isSuccess = false; // Premenná pre zobrazenie ďakovnej správy

  constructor() {
    this.reviews$ = this.reviewsService.getReviews().pipe(catchError(() => { this.loadFailed = true; return of([]); }));
    
    this.reviewForm = this.fb.group({
      author: ['', [Validators.required, Validators.maxLength(60), Validators.pattern(/\S[\s\S]*\S/)]],
      rating: [5, [Validators.required, Validators.min(1), Validators.max(5)]],
      text: ['', [Validators.required, Validators.maxLength(2000), Validators.pattern(/^\s*\S[\s\S]{8,}\S\s*$/)]]
    });
  }

  toggleForm(): void {
    this.showForm = !this.showForm;
    // Ak formulár zatvárame, môžeme resetovať stav úspechu
    if (!this.showForm) {
      this.isSuccess = false;
    }
  }

  setRating(rating: number): void {
    this.reviewForm.patchValue({ rating });
  }

  // Funkcia na resetovanie po úspechu (volaná aj z HTML tlačidla)
  resetFormAfterSuccess(): void {
    this.isSuccess = false;
    this.reviewForm.reset({ rating: 5, author: '', text: '' });
  }

  async onSubmit(): Promise<void> {
    if (this.isDemo || this.isSubmitting) return;
    if (navigator.onLine === false) return this.notify.error('Si bez internetu. Recenziu odošli, keď sa pripojíš.');
    if (this.reviewForm.valid) {
      this.isSubmitting = true;
      
      const newReview: Review = {
        author: this.reviewForm.value.author.trim(),
        text: this.reviewForm.value.text.trim(),
        rating: this.reviewForm.value.rating,
        date: Timestamp.now()
      };

      try {
        await this.reviewsService.addReview(newReview);
        
        // Nastavenie stavu úspechu
        this.isSuccess = true;
        
        // Reset formulára na pozadie
        this.reviewForm.reset({ rating: 5, author: '', text: '' });
        
        // Voliteľné: Ak chceš formulár po pár sekundách úplne zavrieť
        // setTimeout(() => { this.showForm = false; this.isSuccess = false; }, 5000);

      } catch (error) {
        console.error('Chyba pri odosielaní recenzie:', error);
        this.notify.error('Recenziu sa nepodarilo odoslať. Skús to neskôr.');
      } finally {
        this.isSubmitting = false;
      }
    } else {
      // Označíme všetky polia ako dotknuté, aby sa zobrazili chyby, ak používateľ klikne na odoslať
      this.reviewForm.markAllAsTouched();
    }
  }
}