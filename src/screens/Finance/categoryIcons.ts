import type { ElementType } from 'react';
import { Baby, Bus, HeartPulse, MoreHorizontal, Receipt, ShoppingBag, ShoppingCart, Utensils } from 'lucide-react';
import type { Category } from '../../lib/financeExpense';

export const CATEGORY_ICONS: Record<Category, ElementType> = { food: Utensils, grocery: ShoppingCart, baby: Baby, transport: Bus, shopping: ShoppingBag, bills: Receipt, health: HeartPulse, other: MoreHorizontal };
