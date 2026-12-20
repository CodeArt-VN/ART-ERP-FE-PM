import { defaultTaskTypeForParent } from './task-default-type.util';

describe('task-default-type.util', () => {
	const allTypes = ['Project', 'Folder', 'List', 'Backlog', 'Task', 'Todo', 'Milestone'];

	it('defaults to Project under Space or no parent', () => {
		expect(defaultTaskTypeForParent(null, allTypes)).toBe('Project');
		expect(defaultTaskTypeForParent('Space', allTypes)).toBe('Project');
	});

	it('defaults to List under Project or Folder', () => {
		expect(defaultTaskTypeForParent('Project', allTypes)).toBe('List');
		expect(defaultTaskTypeForParent('Folder', allTypes)).toBe('List');
	});

	it('defaults to Task under List or Backlog', () => {
		expect(defaultTaskTypeForParent('List', allTypes)).toBe('Task');
		expect(defaultTaskTypeForParent('Backlog', allTypes)).toBe('Task');
	});

	it('defaults to Todo under Task', () => {
		expect(defaultTaskTypeForParent('Task', allTypes)).toBe('Todo');
	});

	it('falls back to the first allowed type when preferred is blocked', () => {
		expect(defaultTaskTypeForParent('Task', ['Milestone'])).toBe('Milestone');
	});
});
