/** Default child Type when creating a PM task under the current parent. */
export function defaultTaskTypeForParent(parentType?: string | null, allowedCodes: string[] = []): string {
	const preferred = preferredChildType(parentType);
	if (!allowedCodes.length) {
		return preferred;
	}
	if (allowedCodes.includes(preferred)) {
		return preferred;
	}
	return allowedCodes[0];
}

function preferredChildType(parentType?: string | null): string {
	switch (parentType) {
		case 'Project':
		case 'Folder':
			return 'List';
		case 'List':
		case 'Backlog':
			return 'Task';
		case 'Task':
			return 'Todo';
		case 'Todo':
		case 'Milestone':
			return 'Todo';
		default:
			return 'Project';
	}
}
