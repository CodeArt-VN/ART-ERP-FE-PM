/** Keep every Customize Shown field. Empty list falls back to Name + Owner. */
export function keepShownViewFields(fields: any[] = [], defaults: any[] = []) {
	const cleaned = (fields || []).filter((field) => !!field?.Code);
	if (!cleaned.length) {
		return (defaults || []).map((field, index) => ({ ...field, Sort: index + 1 }));
	}

	const nameField = cleaned.find((field) => field.Code == 'Name') || (defaults || []).find((field) => field.Code == 'Name');
	const rest = cleaned.filter((field) => field.Code != 'Name');
	return [nameField, ...rest].filter(Boolean).map((field, index) => ({
		Code: field.Code || '',
		Name: field.Name || '',
		Icon: field.Icon || '',
		Color: field.Color || '',
		Sort: index + 1,
	}));
}

export function fieldMatchesSearch(field: any, keyword: string, translateName: (key: string) => string = (key) => key) {
	const k = String(keyword || '')
		.trim()
		.toLowerCase();
	if (!k) {
		return true;
	}
	const name = String(field?.Name || '');
	const code = String(field?.Code || '');
	const translatedName = String(translateName(name) || '');
	const translatedCode = String(translateName(code) || '');
	return [name, code, translatedName, translatedCode].some((value) => value.toLowerCase().includes(k));
}

export function toggleColumnFlag(map: Record<string, boolean> = {}, columnId: string) {
	if (!columnId) {
		return { ...(map || {}) };
	}
	return {
		...(map || {}),
		[columnId]: !map?.[columnId],
	};
}

function toFiniteNumber(value: any): number | null {
	if (value === null || value === undefined || value === '') {
		return null;
	}
	const n = Number(value);
	return Number.isFinite(n) ? n : null;
}

/** Catalog rows (Status / Priority / Type) keep workflow Sort, not display Name. */
export function sortCatalogBySortField(rows: any[] = []) {
	return [...(rows || [])].sort((a, b) => (toFiniteNumber(a?.Sort) ?? 0) - (toFiniteNumber(b?.Sort) ?? 0));
}

export interface AxisSortDef {
	label: string;
	sort?: number | null;
	typeOrder?: number | null;
}

/**
 * Customize Horizontal/Vertical order: catalog Sort (and Status Type), never Code or Name.
 * Axes without Sort (Owner, dates, user fields) keep insertion order.
 */
export function sortAxisDefs<T extends AxisSortDef>(defs: T[] = [], order: string | null = null): T[] {
	if (order !== 'asc' && order !== 'desc') {
		return defs;
	}
	const dir = order === 'desc' ? -1 : 1;
	return [...defs].sort((a, b) => {
		const aType = toFiniteNumber(a?.typeOrder);
		const bType = toFiniteNumber(b?.typeOrder);
		if (aType != null && bType != null && aType !== bType) {
			return dir * (aType - bType);
		}
		const aSort = toFiniteNumber(a?.sort);
		const bSort = toFiniteNumber(b?.sort);
		if (aSort != null || bSort != null) {
			const cmp = (aSort ?? Number.MAX_SAFE_INTEGER) - (bSort ?? Number.MAX_SAFE_INTEGER);
			return cmp ? dir * cmp : 0;
		}
		return 0;
	});
}
