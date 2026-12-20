import { formatGanttWeekRange, ganttUiLocale, weekScaleEnd } from './task-gantt-scale.util';

describe('task-gantt-scale.util', () => {
	it('ends the week six days after the start', () => {
		const start = new Date(2026, 11, 14);
		const end = weekScaleEnd(start);
		expect(end.getFullYear()).toBe(2026);
		expect(end.getMonth()).toBe(11);
		expect(end.getDate()).toBe(20);
	});

	it('writes a forward week range', () => {
		const start = new Date(2026, 11, 14);
		const label = formatGanttWeekRange(start, 'en-US', 'Week', 51);
		expect(label.startsWith('Week #51,')).toBe(true);
		expect(label.includes('14')).toBe(true);
		expect(label.includes('20')).toBe(true);
		expect(label.indexOf('14')).toBeLessThan(label.lastIndexOf('20'));
	});

	it('maps Vietnamese UI language to vi-VN', () => {
		expect(ganttUiLocale('vi-VN')).toBe('vi-VN');
		expect(ganttUiLocale('en-US')).toBe('en-US');
	});
});
