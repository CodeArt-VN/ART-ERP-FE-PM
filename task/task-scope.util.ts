/** Keep the selected header node and rows whose parent chain reaches that node. */
export function scopeTasksToSelectedNode(items: any[] = [], selectedId: number | string | null = null): any[] {
	const rootId = selectedId == null || selectedId === '' || selectedId === 'null' ? null : Number(selectedId);
	if (!rootId || !items?.length) {
		return items || [];
	}

	const byId = new Map(items.map((item) => [item.Id, item]));
	return items.filter((item) => isUnderSelectedNode(item, rootId, byId));
}

function isUnderSelectedNode(item: any, rootId: number, byId: Map<any, any>): boolean {
	let current = item;
	const seen = new Set<number>();
	while (current) {
		if (Number(current.Id) === rootId) {
			return true;
		}
		if (seen.has(current.Id)) {
			return false;
		}
		seen.add(current.Id);
		current = current.IDParent != null ? byId.get(current.IDParent) : null;
	}
	return false;
}
