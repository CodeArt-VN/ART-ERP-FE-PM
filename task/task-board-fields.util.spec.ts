import { fieldMatchesSearch, keepShownViewFields, toggleColumnFlag } from './task-board-fields.util';

describe('task-board-fields.util', () => {
	const defaults = [
		{ Code: 'Name', Name: 'Name', Icon: '', Color: '' },
		{ Code: 'IDOwner', Name: 'Owner', Icon: '', Color: '' },
	];

	it('keeps every Shown field the user enabled', () => {
		const kept = keepShownViewFields(
			[
				{ Code: 'Name', Name: 'Name' },
				{ Code: 'Status', Name: 'Status' },
				{ Code: 'Priority', Name: 'Priority' },
				{ Code: 'Deadline', Name: 'Deadline' },
				{ Code: 'Code', Name: 'Code' },
				{ Code: 'IDParent', Name: 'Parent' },
			],
			defaults
		);
		expect(kept.map((field) => field.Code)).toEqual(['Name', 'Status', 'Priority', 'Deadline', 'Code', 'IDParent']);
	});

	it('falls back to Name + Owner when Shown is empty', () => {
		expect(keepShownViewFields([], defaults).map((field) => field.Code)).toEqual(['Name', 'IDOwner']);
	});

	it('matches translated field names such as Loại for Type', () => {
		const translate = (key: string) => (key === 'Type' ? 'Loại' : key);
		expect(fieldMatchesSearch({ Code: 'Type', Name: 'Type' }, 'Loại', translate)).toBe(true);
		expect(fieldMatchesSearch({ Code: 'Type', Name: 'Type' }, 'xyz', translate)).toBe(false);
	});

	it('toggles name-only on one column without touching the others', () => {
		const next = toggleColumnFlag({ Open: true, Done: false }, 'Done');
		expect(next.Open).toBe(true);
		expect(next.Done).toBe(true);
		expect(toggleColumnFlag(next, 'Open').Open).toBe(false);
		expect(toggleColumnFlag(next, 'Open').Done).toBe(true);
	});
});
