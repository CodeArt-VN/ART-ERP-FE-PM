import { scopeTasksToSelectedNode } from './task-scope.util';

describe('task-scope.util', () => {
	const items = [
		{ Id: 1, IDParent: null, Name: 'ART-ERP AI' },
		{ Id: 141, IDParent: 1, Name: 'CRM' },
		{ Id: 157, IDParent: 141, Name: 'CRM P1' },
		{ Id: 152, IDParent: 157, Name: 'CRM-09' },
		{ Id: 58, IDParent: 1, Name: 'Module kế toán' },
		{ Id: 153, IDParent: null, Name: 'Orphan task' },
	];

	it('keeps the selected folder and nested children only', () => {
		expect(scopeTasksToSelectedNode(items, 141).map((item) => item.Id)).toEqual([141, 157, 152]);
	});

	it('returns the original list when no header node is selected', () => {
		expect(scopeTasksToSelectedNode(items, null)).toEqual(items);
	});
});
