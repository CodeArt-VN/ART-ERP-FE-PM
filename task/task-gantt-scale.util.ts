import { formatDisplay } from 'src/app/services/static/date-format.util';

export function ganttUiLocale(lang?: string | null): string {
	return String(lang || '')
		.toLowerCase()
		.startsWith('vi')
		? 'vi-VN'
		: 'en-US';
}

export function addDays(date: Date, days: number): Date {
	const next = new Date(date.getTime());
	next.setDate(next.getDate() + days);
	return next;
}

/** Week scale end is start + 6 days so the range reads forward. */
export function weekScaleEnd(start: Date): Date {
	return addDays(start, 6);
}

export function formatGanttDayMonth(date: Date, locale: string): string {
	void locale;
	return formatDisplay(date, 'date');
}

export function formatGanttWeekday(date: Date, locale: string): string {
	return `${date.getDate()} ${date.toLocaleDateString(locale, { weekday: 'short' })}`;
}

export function formatGanttMonthYear(date: Date, locale: string): string {
	return date.toLocaleDateString(locale, { month: 'long', year: 'numeric' });
}

export function formatGanttWeekRange(start: Date, locale: string, weekLabel: string, weekNum: string | number): string {
	const end = weekScaleEnd(start);
	return `${weekLabel} #${weekNum}, ${formatGanttDayMonth(start, locale)} - ${formatGanttDayMonth(end, locale)}`;
}
