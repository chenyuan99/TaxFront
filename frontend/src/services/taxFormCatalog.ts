import forms from './taxFormEntries.json';

function searchKey(value: string) {
    return value.toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function findForms(query: string, category: string) {
    const needle = searchKey(query);
    return forms.filter(form =>
        (category === 'all' || form.category === category) &&
        [form.id, form.name, form.description, ...form.commonUses].some(text => searchKey(text).includes(needle))
    );
}
