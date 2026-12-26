import { Component, OnInit } from '@angular/core';
import { NgxEchartsModule } from 'ngx-echarts';
import { StatsService } from '../../services/stats.service';
import { Stats } from '../../models/stats.interface';
import { isEmptyChart, pieChart } from '../dashboard/dashboard-charts';

@Component({
  selector: 'app-graph',
  standalone: true,
  imports: [NgxEchartsModule],
  templateUrl: './piechart.html',
  styleUrls: ['./piechart.scss'],
})
export class Piechart implements OnInit {
  chartOptions: any = {};
  loading = true;
  failed = false;
  isEmptyChart = isEmptyChart;

  constructor(private statsService: StatsService) {}

  ngOnInit(): void {
    this.statsService.getOverallStats().subscribe({
      next: data => {
        this.setChartOptions(data);
        this.loading = false;
      },
      error: () => {
        this.failed = true;
        this.loading = false;
      }
    });
  }

  /** Rovnaký prstenec ako na prehľade: farby z témy a hodnoty v legende, nič sa neoreže. */
  setChartOptions(data: Stats[]): void {
    const totals: Record<string, number> = {};
    for (const row of data) totals[row.name] = (totals[row.name] || 0) + (Number(row.value) || 0);
    this.chartOptions = pieChart(totals, 'Štatistiky používateľov', '');
  }
}
