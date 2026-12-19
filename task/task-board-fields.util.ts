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
