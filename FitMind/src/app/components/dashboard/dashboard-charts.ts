/**
 * Grafy na prehľade (ECharts).
 *
 * Všetky grafy berú farby a písmo z témy (styles/_theme.scss → theme.ts), takže
 * vyzerajú rovnako ako zvyšok appky. Prázdny graf vracia { empty: true } a karta
 * namiesto prázdneho plátna ukáže vlastný prázdny stav.
 */
import { themeColors } from '../../theme';

type Theme = ReturnType<typeof themeColors>;

/** Farba kategórie je pevná podľa kľúča, nie podľa poradia – po zmene obdobia sa neprefarbí. */
const SERIES_SLOT: Record<string, number> = {
  breakfast: 0, lunch: 1, dinner: 2, snack: 3, other: 4,
  food: 0, drink: 1,
  cardio: 0, strength: 1, flexibility: 2, sports: 3
};

const LABELS: Record<string, string> = {
  breakfast: 'Raňajky',
  lunch: 'Obed',
  dinner: 'Večera',
  snack: 'Desiata',
  other: 'Iné',
  food: 'Jedlo',
  drink: 'Nápoje',
  cardio: 'Kardio',
  strength: 'Sila',
  flexibility: 'Strečing',
  sports: 'Šport',
  low: 'nízka', medium: 'stredná', high: 'vysoká',
  excellent: 'výborná', good: 'dobrá', fair: 'priemerná', average: 'priemerná', poor: 'slabá', bad: 'slabá'
};

/** Slovenský názov kategórie (raňajky, kardio…). */
export function chartLabel(key: string): string {
  return LABELS[key] || key;
}

export function isEmptyChart(option: any): boolean {
  return !option || option.empty === true || !option.series;
}

const number = (v: number) => Math.round(v).toLocaleString('sk-SK');

function base(t: Theme) {
  return {
    textStyle: { fontFamily: t.font, color: t.textSoft },
    animationDuration: 500,
    animationEasing: 'cubicOut',
    tooltip: {
      backgroundColor: t.surface2,
      borderColor: t.line,
      borderWidth: 1,
      padding: [8, 12],
      textStyle: { color: t.text, fontFamily: t.font, fontSize: 13 },
      extraCssText: 'border-radius: 8px; box-shadow: 0 8px 24px rgba(0,0,0,.4);'
    }
  };
}

function toDate(value: any): Date | null {
  if (!value) return null;
  if (value.seconds !== undefined) return new Date(value.seconds * 1000);
  if (typeof value.toDate === 'function') return value.toDate();
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

/** Prstencový graf rozdelenia (kalórie podľa jedla, cvičenie podľa typu…) so súčtom v strede. */
export function pieChart(data: Record<string, number> | null | undefined, title: string, unit = 'kcal'): any {
  const t = themeColors();
  const entries = Object.entries(data || {})
    .map(([key, value]) => ({ key, value: Number(value) || 0 }))
    .filter(e => e.value > 0)
    .sort((a, b) => (SERIES_SLOT[a.key] ?? 9) - (SERIES_SLOT[b.key] ?? 9));

  if (entries.length === 0) return { empty: true };

  const total = entries.reduce((sum, e) => sum + e.value, 0);
  const items = entries.map((e, i) => ({
    name: chartLabel(e.key),
    value: Math.round(e.value * 10) / 10,
    itemStyle: { color: t.series[SERIES_SLOT[e.key] ?? (i % t.series.length)] }
  }));
  const b = base(t);

  return {
    ...b,
    tooltip: {
      ...b.tooltip,
      trigger: 'item',
      formatter: (p: any) => `${p.name}<br/><b>${number(p.value)} ${unit}</b> · ${Math.round(p.percent)} %`
    },
    // Legenda s hodnotami – kategória sa nikdy nerozlišuje len farbou
    legend: {
      // bez stránkovania: pri viacerých položkách sa zalomí do druhého riadku
      type: 'plain',
      bottom: 0,
      left: 'center',
      width: '92%',
      icon: 'roundRect',
      itemWidth: 10,
      itemHeight: 10,
      itemGap: 14,
      textStyle: { color: t.textSoft, fontFamily: t.font, fontSize: 13 },
      formatter: (name: string) => {
        const item = items.find(d => d.name === name);
        return item ? `${name}  ${number(item.value)}` : name;
      }
    },
    graphic: [{
      type: 'group',
      left: 'center',
      top: '40%',
      bounding: 'raw',
      children: [
        { type: 'text', style: { text: number(total), x: 0, y: -10, fill: t.text, font: `600 22px ${t.font}`, align: 'center', verticalAlign: 'middle' } },
        { type: 'text', style: { text: unit, x: 0, y: 14, fill: t.muted, font: `500 12px ${t.font}`, align: 'center', verticalAlign: 'middle' } }
      ]
    }],
    series: [{
      name: title,
      type: 'pie',
      center: ['50%', '40%'],
      radius: ['52%', '72%'],
      padAngle: entries.length > 1 ? 2 : 0,
      itemStyle: { borderRadius: 4, borderColor: t.surface, borderWidth: entries.length > 1 ? 2 : 0 },
      label: { show: false },
      labelLine: { show: false },
      emphasis: { scale: true, scaleSize: 4, label: { show: false } },
      data: items
    }]
  };
}

/**
 * Kalórie po dňoch ako na úvodnej stránke: tiché stĺpce, dnešok zelený, prerušovaná čiara cieľa.
 * days – od najstaršieho dňa; vlastné obdobie môže skončiť aj pred dneškom.
 */
export function dayBarChart(days: Array<{ date: Date; value: number }>, target: number, unit = 'kcal'): any {
  if (!days.some(d => d.value > 0)) return { empty: true };
  const t = themeColors();
  const b = base(t);
  const today = new Date().toDateString();
  const isToday = (d: Date) => d.toDateString() === today;
  const WEEKDAYS = ['Ne', 'Po', 'Ut', 'St', 'Št', 'Pi', 'So'];
  const label = (d: Date) => isToday(d) ? 'Dnes'
    : days.length <= 7 ? WEEKDAYS[d.getDay()]
    : d.toLocaleDateString('sk-SK', { day: 'numeric', month: 'numeric' });

  return {
    ...b,
    grid: { left: 0, right: 0, top: 28, bottom: 28 },
    tooltip: {
      ...b.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: t.line } },
      formatter: (ps: any[]) => {
        const d = days[ps[0].dataIndex];
        return `${d.date.toLocaleDateString('sk-SK', { weekday: 'long', day: 'numeric', month: 'long' })}<br/><b>${number(d.value)} ${unit}</b>`;
      }
    },
    xAxis: {
      type: 'category',
      data: days.map(d => label(d.date)),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { color: t.muted, fontFamily: t.font, fontSize: 12, hideOverlap: true, margin: 12 }
    },
    yAxis: {
      type: 'value',
      show: false,
      max: (v: any) => Math.max(v.max, target) * 1.05
    },
    series: [{
      name: 'Kalórie',
      type: 'bar',
      barMaxWidth: 56,
      barCategoryGap: days.length <= 7 ? '24%' : '30%',
      data: days.map(d => ({
        value: Math.round(d.value),
        itemStyle: { color: isToday(d.date) ? t.primary : t.faint, borderRadius: [4, 4, 0, 0] }
      })),
      markLine: target ? {
        silent: true,
        symbol: 'none',
        lineStyle: { color: t.textSoft, type: 'dashed', width: 1, opacity: 0.7 },
        label: { formatter: `cieľ ${number(target)}`, position: 'insideStartTop', color: t.textSoft, backgroundColor: t.surface, padding: [3, 6], borderRadius: 4, fontFamily: t.font, fontSize: 12 },
        data: [{ yAxis: target }]
      } : undefined
    }]
  };
}

/**
 * Čiarový graf jednej hodnoty v čase (váha, spánok, nálada, stres).
 * range – pevná os (nálada a stres 0–10), unit – jednotka v tooltipe.
 */
export function lineChart(data: any[] | null | undefined, valueKey: string, title: string, unit = '', range?: [number, number]): any {
  const t = themeColors();
  const points = (data || [])
    .map(d => ({ date: toDate(d.date), value: Number(d[valueKey]) }))
    .filter((p): p is { date: Date; value: number } => !!p.date && !isNaN(p.value));

  if (points.length === 0) return { empty: true };

  const b = base(t);
  const day = (d: Date) => d.toLocaleDateString('sk-SK', { day: 'numeric', month: 'numeric' });
  const fullDay = (d: Date) => d.toLocaleDateString('sk-SK', { day: 'numeric', month: 'long' });
  const values = points.map(p => p.value);
  const text = (v: number) => v.toLocaleString('sk-SK', { maximumFractionDigits: 1 });
  const pad = (Math.max(...values) - Math.min(...values)) * 0.2 || 1;

  return {
    ...b,
    grid: { left: 8, right: 16, top: 16, bottom: 8, containLabel: true },
    tooltip: {
      ...b.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'line', lineStyle: { color: t.muted, type: 'dashed' } },
      formatter: (ps: any[]) => {
        const p = ps[0];
        return `${fullDay(points[p.dataIndex].date)}<br/><b>${text(p.value)} ${unit}</b>`;
      }
    },
    xAxis: {
      type: 'category',
      boundaryGap: false,
      data: points.map(p => day(p.date)),
      axisLine: { lineStyle: { color: t.line } },
      axisTick: { show: false },
      axisLabel: { color: t.muted, fontFamily: t.font, fontSize: 12, hideOverlap: true, margin: 12 }
    },
    yAxis: {
      type: 'value',
      min: range ? range[0] : (v: any) => Math.max(0, Math.floor(v.min - pad)),
      max: range ? range[1] : (v: any) => Math.ceil(v.max + pad),
      ...(range ? { interval: (range[1] - range[0]) / 5 } : { splitNumber: 4 }),
      axisLabel: { color: t.muted, fontFamily: t.font, fontSize: 12, formatter: text },
      splitLine: { lineStyle: { color: t.line } }
    },
    series: [{
      name: title,
      type: 'line',
      data: values,
      smooth: 0.25,
      smoothMonotone: 'x',
      showSymbol: points.length <= 20,
      symbol: 'circle',
      symbolSize: 8,
      lineStyle: { width: 2, color: t.primary },
      itemStyle: { color: t.primary, borderColor: t.surface, borderWidth: 2 },
      areaStyle: {
        color: {
          type: 'linear', x: 0, y: 0, x2: 0, y2: 1,
          colorStops: [
            { offset: 0, color: 'rgba(61, 220, 132, 0.18)' },
            { offset: 1, color: 'rgba(61, 220, 132, 0)' }
          ]
        }
      }
    }]
  };
}
