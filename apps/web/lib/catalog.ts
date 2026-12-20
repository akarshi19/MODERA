import { useCallback, useEffect, useState } from 'react';
import { api, type Category, COLORS, type CustomColor, messageOf } from './api';

// The categories and colours a person can pick from: the shared ones plus any
// they added. Shared by the add and edit pages.
export function useCatalog() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [custom, setCustom] = useState<CustomColor[]>([]);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    Promise.all([api<Category[]>('/categories'), api<CustomColor[]>('/colors')])
      .then(([cats, colors]) => {
        setCategories(cats);
        setCustom(colors);
      })
      .catch((failure) => setProblem(messageOf(failure)));
  }, []);

  // Name -> colour, for the dots next to a colour name.
  const colors: Record<string, string> = {
    ...COLORS,
    ...Object.fromEntries(custom.map((c) => [c.name, c.hex])),
  };

  const addCategory = useCallback(async (name: string, slot: string) => {
    const made = await api<Category>('/categories', { method: 'POST', body: { name, slot } });
    setCategories((all) => [...all, made]);
    return made;
  }, []);

  const removeCategory = useCallback(async (id: number) => {
    await api(`/categories/${id}`, { method: 'DELETE' });
    setCategories((all) => all.filter((c) => c.id !== id));
  }, []);

  const addColor = useCallback(async (name: string, hex: string) => {
    const made = await api<CustomColor>('/colors', { method: 'POST', body: { name, hex } });
    setCustom((all) => [...all, made]);
    return made;
  }, []);

  const removeColor = useCallback(async (color: CustomColor) => {
    await api(`/colors/${color.id}`, { method: 'DELETE' });
    setCustom((all) => all.filter((c) => c.id !== color.id));
  }, []);

  return { categories, custom, colors, problem, addCategory, removeCategory, addColor, removeColor };
}

export type Catalog = ReturnType<typeof useCatalog>;
