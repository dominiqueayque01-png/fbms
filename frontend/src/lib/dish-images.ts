import { MenuItem } from '../types/domain';

export interface DishPhotoPreset {
  id: string;
  label: string;
  url: string;
}

export const DISH_PHOTO_PRESETS: DishPhotoPreset[] = [
  { id: 'pork', label: 'Meat / Adobo', url: '/dishes/pork-viand.jpg' },
  { id: 'soup', label: 'Sinigang / Soup', url: '/dishes/sinigang-soup.jpg' },
  { id: 'gulay', label: 'Gulay / Veggies', url: '/dishes/gulay-pinakbet.jpg' },
  { id: 'breakfast', label: 'Breakfast / Silog', url: '/dishes/breakfast-silog.jpg' },
  { id: 'lumpia', label: 'Lumpia / Fried', url: '/dishes/lumpiang-shanghai.jpg' },
  { id: 'palamig', label: 'Palamig / Drinks', url: '/dishes/palamig-gulaman.jpg' },
  { id: 'fish', label: 'Fish / Isda', url: '/dishes/fried-fish.jpg' },
];

/**
 * Returns the dish's custom uploaded photo if set, otherwise matches a crisp
 * built-in Filipino dish photograph by dish name or category.
 */
export function getDishImageUrl(
  item: Pick<MenuItem, 'name' | 'imageUrl' | 'availabilityPeriod' | 'category'>,
): string {
  if (item.imageUrl && item.imageUrl.trim().length > 0) {
    return item.imageUrl.trim();
  }

  const text = `${item.name} ${item.category?.name ?? ''}`.toLowerCase();

  if (/(palamig|gulaman|sago|juice|drink|beverage|iced|coke|tea|shake|melon|buko)/.test(text)) {
    return '/dishes/palamig-gulaman.jpg';
  }
  if (/(lumpia|shanghai|turon|okoy|siomai|empanada|spring roll|dynamite|kikiam)/.test(text)) {
    return '/dishes/lumpiang-shanghai.jpg';
  }
  if (/(sinigang|nilaga|tinola|bulalo|sabaw|sopas|goto|lugaw|arroz|batchoy|mami|lomi|soup|pares)/.test(text)) {
    return '/dishes/sinigang-soup.jpg';
  }
  if (/(isda|bangus|tilapia|galunggong|fish|daing|escabeche|tuna|salmon|paksiw|pritong isda|tuyo|pusit|shrimp|hipon)/.test(text)) {
    return '/dishes/fried-fish.jpg';
  }
  if (/(gulay|pinakbet|pakbet|chopsuey|monggo|munggo|laing|sitaw|ampalaya|talong|sayote|repolyo|kalabasa|gising|ginataan|veggie|vegetable|bicol)/.test(text)) {
    return '/dishes/gulay-pinakbet.jpg';
  }
  if (
    item.availabilityPeriod === 'BREAKFAST' ||
    /(almusal|breakfast|silog|itlog|egg|hotdog|longganisa|tocino|tapa|corned|ham|bacon|spaghetti|pancit|bihon|canton|rice|kanin|torta)/.test(
      text,
    )
  ) {
    return '/dishes/breakfast-silog.jpg';
  }
  return '/dishes/pork-viand.jpg';
}

/**
 * Compresses an uploaded or camera-captured image file on the client into a small
 * 480x360 JPEG data URL (~25-50 KB) so it persists cleanly in PostgreSQL across cloud restarts.
 */
export function compressDishPhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read selected photo.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Invalid image file.'));
      img.onload = () => {
        const targetW = 480;
        const targetH = 360;
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas not supported on this browser.'));
          return;
        }

        // Center-crop to 4:3
        const srcRatio = img.width / img.height;
        const dstRatio = targetW / targetH;
        let sx = 0;
        let sy = 0;
        let sw = img.width;
        let sh = img.height;

        if (srcRatio > dstRatio) {
          sw = img.height * dstRatio;
          sx = (img.width - sw) / 2;
        } else {
          sh = img.width / dstRatio;
          sy = (img.height - sh) / 2;
        }

        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
