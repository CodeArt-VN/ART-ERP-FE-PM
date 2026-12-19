import { fieldMatchesSearch, keepShownViewFields, sortAxisDefs, sortCatalogBySortField, toggleColumnFlag } from './task-board-fields.util';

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

	it('orders catalog rows by Sort, not Name', () => {
		const ordered = sortCatalogBySortField([
			{ Code: 'b', Name: 'Alpha', Sort: 2 },
			{ Code: 'a', Name: 'Zulu', Sort: 1 },
		]);
		expect(ordered.map((row) => row.Code)).toEqual(['a', 'b']);
	});

	it('orders axis defs by Sort when Customize asks asc/desc', () => {
		const defs = [
			{ label: 'Alpha', sort: 3 },
			{ label: 'Zulu', sort: 1 },
			{ label: 'Mike', sort: 2 },
		];
		expect(sortAxisDefs(defs, 'asc').map((row) => row.label)).toEqual(['Zulu', 'Mike', 'Alpha']);
		expect(sortAxisDefs(defs, 'desc').map((row) => row.label)).toEqual(['Alpha', 'Mike', 'Zulu']);
	});

	it('orders Priority by Sort, not Code or Name', () => {
		const defs = [
			{ label: 'Not important', sort: 4 },
			{ label: 'Important & Urgent', sort: 1 },
			{ label: 'Not important & Urgent', sort: 3 },
			{ label: 'Important', sort: 2 },
		];
		expect(sortAxisDefs(defs, 'asc').map((row) => row.label)).toEqual([
			'Important & Urgent',
			'Important',
			'Not important & Urgent',
			'Not important',
		]);
		expect(sortAxisDefs(defs, 'desc').map((row) => row.label)).toEqual([
			'Not important',
			'Not important & Urgent',
			'Important',
			'Important & Urgent',
		]);
	});

	it('keeps Status Type order, then Sort', () => {
		const defs = [
			{ label: 'Closed A', sort: 1, typeOrder: 2 },
			{ label: 'Open B', sort: 2, typeOrder: 0 },
			{ label: 'Open A', sort: 1, typeOrder: 0 },
		];
		expect(sortAxisDefs(defs, 'asc').map((row) => row.label)).toEqual(['Open A', 'Open B', 'Closed A']);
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
