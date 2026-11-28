'use client';

import { useState } from 'react';

const PRESET_SIZES = ['M', 'L', 'XL', 'XXL'] as const;

function normalizeSku(input: string): string {
  if (!input) return '';
  return input
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .substring(0, 50);
}

const BN_COLOR_MAP: Record<string, string> = {
  'কালো': 'BLACK',
  'লাল': 'RED',
  'সাদা': 'WHITE',
  'নীল': 'BLUE',
  'সবুজ': 'GREEN',
  'হলুদ': 'YELLOW',
  'গোলাপি': 'PINK',
  'গোলাপী': 'PINK',
  'কমলা': 'ORANGE',
  'বেগুনি': 'PURPLE',
  'বেগুনী': 'PURPLE',
  'বাদামি': 'BROWN',
  'বাদামী': 'BROWN',
  'ধূসর': 'GREY',
  'ছাই': 'GREY',
  'আকাশি': 'SKYBLUE',
  'মেরুন': 'MAROON',
  'সোনালী': 'GOLD',
  'রুপালী': 'SILVER',
};

function toCleanSkuSegment(text: string, fallbackPrefix: string, index = 1): string {
  if (!text || typeof text !== 'string') return `${fallbackPrefix}${index}`;
  const ascii = normalizeSku(text);
  if (ascii.length >= 1) {
    return ascii;
  }
  const trimmed = text.trim();
  if (BN_COLOR_MAP[trimmed]) {
    return BN_COLOR_MAP[trimmed];
  }
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = ((hash << 5) - hash) + trimmed.charCodeAt(i);
    hash |= 0;
  }
  const hex = Math.abs(hash).toString(36).toUpperCase().slice(-3);
  return `${fallbackPrefix}${index}${hex ? `-${hex}` : ''}`;
}

export interface SizeVariant {
  size: string;
  stock: number;
}

export interface ColorVariant {
  name: string;
  sku: string;
  priceOverride: string;
  stock: number;
}

export interface VariantState {
  sizes: SizeVariant[];
  otherSizeLabel: string;
  otherSizeEnabled: boolean;
  colors: ColorVariant[];
}

export function createEmptyVariantState(): VariantState {
  return {
    sizes: [],
    otherSizeLabel: '',
    otherSizeEnabled: false,
    colors: [],
  };
}

export function buildVariantPayloads(
  baseSku: string,
  basePrice: number,
  state: VariantState,
): Array<{ name: string; sku: string; regularPrice: number; stock: number; sortOrder: number }> {
  const variants: Array<{ name: string; sku: string; regularPrice: number; stock: number; sortOrder: number }> = [];
  let sortOrder = 0;
  const cleanBase = normalizeSku(baseSku) || 'HM-PRD';
  const usedSkus = new Set<string>();

  const makeUniqueSku = (candidate: string): string => {
    let clean = candidate.replace(/-+$/, '').replace(/-+/g, '-').trim();
    if (!clean) clean = `${cleanBase}-V`;
    let unique = clean;
    let attempt = 1;
    while (usedSkus.has(unique.toUpperCase())) {
      unique = `${clean}-${attempt++}`;
    }
    usedSkus.add(unique.toUpperCase());
    return unique;
  };

  // Consolidate sizes: explicit sizes + otherSizeLabel if enabled and not already in sizes
  const combinedSizes = [...(state.sizes || [])];
  if (state.otherSizeEnabled && state.otherSizeLabel?.trim()) {
    const trimmed = state.otherSizeLabel.trim();
    if (!combinedSizes.some((s) => s.size.toLowerCase() === trimmed.toLowerCase())) {
      combinedSizes.push({ size: trimmed, stock: 0 });
    }
  }

  const hasSizes = combinedSizes.length > 0;
  const colors = state.colors || [];
  const hasColors = colors.length > 0;

  if (hasSizes && hasColors) {
    for (let sIdx = 0; sIdx < combinedSizes.length; sIdx++) {
      const sv = combinedSizes[sIdx];
      const sizeLabel = sv.size;
      const sizeSkuPart = toCleanSkuSegment(sizeLabel, 'SZ', sIdx + 1);

      for (let cIdx = 0; cIdx < colors.length; cIdx++) {
        const cv = colors[cIdx];
        const colorLabel = cv.name;
        const colorSkuPart = cv.sku
          ? (normalizeSku(cv.sku) || toCleanSkuSegment(cv.name, 'C', cIdx + 1))
          : toCleanSkuSegment(colorLabel, 'C', cIdx + 1);
        const price = cv.priceOverride ? parseFloat(cv.priceOverride) || basePrice : basePrice;

        const candidateSku = `${cleanBase}-${sizeSkuPart}-${colorSkuPart}`;
        variants.push({
          name: `${sizeLabel} / ${colorLabel}`,
          sku: makeUniqueSku(candidateSku),
          regularPrice: price,
          stock: sv.stock,
          sortOrder: sortOrder++,
        });
      }
    }
  } else if (hasSizes) {
    for (let sIdx = 0; sIdx < combinedSizes.length; sIdx++) {
      const sv = combinedSizes[sIdx];
      const sizeSkuPart = toCleanSkuSegment(sv.size, 'SZ', sIdx + 1);
      const candidateSku = `${cleanBase}-${sizeSkuPart}`;
      variants.push({
        name: sv.size,
        sku: makeUniqueSku(candidateSku),
        regularPrice: basePrice,
        stock: sv.stock,
        sortOrder: sortOrder++,
      });
    }
  } else if (hasColors) {
    for (let cIdx = 0; cIdx < colors.length; cIdx++) {
      const cv = colors[cIdx];
      const colorSkuPart = cv.sku
        ? (normalizeSku(cv.sku) || toCleanSkuSegment(cv.name, 'C', cIdx + 1))
        : toCleanSkuSegment(cv.name, 'C', cIdx + 1);
      const price = cv.priceOverride ? parseFloat(cv.priceOverride) || basePrice : basePrice;
      const candidateSku = `${cleanBase}-${colorSkuPart}`;
      variants.push({
        name: cv.name,
        sku: makeUniqueSku(candidateSku),
        regularPrice: price,
        stock: cv.stock,
        sortOrder: sortOrder++,
      });
    }
  }

  return variants;
}

interface VariantEditorProps {
  baseSku: string;
  basePrice: number;
  value: VariantState;
  onChange: (state: VariantState) => void;
}

export default function VariantEditor({ baseSku, basePrice, value, onChange }: VariantEditorProps) {
  const [newColorName, setNewColorName] = useState('');
  const [customSizeInput, setCustomSizeInput] = useState('');
  const [customSizesList, setCustomSizesList] = useState<string[]>([]);

  const updateSizes = (sizes: SizeVariant[]) => onChange({ ...value, sizes });
  const updateColors = (colors: ColorVariant[]) => onChange({ ...value, colors });

  // Gather all unique sizes: preset + custom + currently selected sizes
  const allAvailableSizes = Array.from(
    new Set([
      ...PRESET_SIZES,
      ...customSizesList,
      ...value.sizes.map((s) => s.size),
    ]),
  );

  const toggleSize = (size: string) => {
    const exists = value.sizes.find((s) => s.size.toLowerCase() === size.toLowerCase());
    if (exists) {
      updateSizes(value.sizes.filter((s) => s.size.toLowerCase() !== size.toLowerCase()));
    } else {
      updateSizes([...value.sizes, { size, stock: 0 }]);
    }
  };

  const handleAddCustomSize = () => {
    const trimmed = customSizeInput.trim();
    if (!trimmed) return;

    if (!customSizesList.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setCustomSizesList((prev) => [...prev, trimmed]);
    }

    if (!value.sizes.some((s) => s.size.toLowerCase() === trimmed.toLowerCase())) {
      updateSizes([...value.sizes, { size: trimmed, stock: 0 }]);
    }

    setCustomSizeInput('');
  };

  const updateSizeStock = (size: string, stock: number) => {
    updateSizes(value.sizes.map((s) => (s.size === size ? { ...s, stock } : s)));
  };

  const addColor = () => {
    const name = newColorName.trim();
    if (!name) return;
    if (value.colors.some((c) => c.name.toLowerCase() === name.toLowerCase())) return;
    updateColors([...value.colors, { name, sku: '', priceOverride: '', stock: 0 }]);
    setNewColorName('');
  };

  const removeColor = (index: number) => {
    updateColors(value.colors.filter((_, i) => i !== index));
  };

  const updateColor = (index: number, field: keyof ColorVariant, val: string | number) => {
    updateColors(value.colors.map((c, i) => (i === index ? { ...c, [field]: val } : c)));
  };

  const hasAnyVariants = value.sizes.length > 0 || value.otherSizeEnabled || value.colors.length > 0;
  const variantPreview = buildVariantPayloads(baseSku, basePrice, value);

  return (
    <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-md)' }}>
      <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: 'var(--space-md)' }}>Variants (Size & Color)</h3>

      {/* ─── Sizes Section ─── */}
      <div style={{ marginBottom: 'var(--space-md)' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
          <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Sizes (Select or Add Custom)</label>
          <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
            {value.sizes.length} selected
          </span>
        </div>

        {/* Custom Size Adder Input */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
          <input
            value={customSizeInput}
            onChange={(e) => setCustomSizeInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleAddCustomSize();
              }
            }}
            placeholder="Add custom size (e.g. Free Size, 39, 40, 42, 50, 52, 54)"
            style={{
              flex: 1,
              padding: '7px 10px',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              fontSize: '0.825rem',
            }}
          />
          <button
            type="button"
            onClick={handleAddCustomSize}
            disabled={!customSizeInput.trim()}
            style={{
              padding: '7px 14px',
              background: '#0E8A44',
              color: '#ffffff',
              border: 'none',
              borderRadius: 6,
              fontSize: '0.825rem',
              fontWeight: 600,
              cursor: customSizeInput.trim() ? 'pointer' : 'not-allowed',
              opacity: customSizeInput.trim() ? 1 : 0.6,
            }}
          >
            + Add Size
          </button>
        </div>

        {/* Size Pills */}
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
          {allAvailableSizes.map((size) => {
            const isSelected = value.sizes.some((s) => s.size.toLowerCase() === size.toLowerCase());
            return (
              <button
                key={size}
                type="button"
                onClick={() => toggleSize(size)}
                style={{
                  padding: '5px 12px',
                  borderRadius: 6,
                  fontSize: '0.825rem',
                  fontWeight: isSelected ? 700 : 500,
                  cursor: 'pointer',
                  border: isSelected ? '1.5px solid #0E8A44' : '1px solid var(--color-border)',
                  background: isSelected ? '#D8EFE2' : '#ffffff',
                  color: isSelected ? '#0E8A44' : 'var(--color-text)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                  transition: 'all 0.15s ease',
                }}
              >
                <span>{size}</span>
                {isSelected && <span style={{ fontSize: '0.8rem' }}>✓</span>}
              </button>
            );
          })}
        </div>

        {/* Stock inputs for selected sizes */}
        {value.sizes.length > 0 && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fill, minmax(160px, 1fr))',
              gap: 8,
              padding: '10px 12px',
              background: '#f8fafc',
              borderRadius: 6,
              border: '1px solid #e2e8f0',
            }}
          >
            {value.sizes.map((sv) => (
              <div key={sv.size} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem' }}>
                <span style={{ minWidth: 40, fontWeight: 700, color: '#0E8A44' }}>{sv.size}</span>
                <span style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>Stock:</span>
                <input
                  type="number"
                  min={0}
                  value={sv.stock}
                  onChange={(e) => updateSizeStock(sv.size, parseInt(e.target.value) || 0)}
                  style={{
                    width: 65,
                    padding: '4px 6px',
                    border: '1px solid var(--color-border)',
                    borderRadius: 4,
                    fontSize: '0.8rem',
                    background: '#fff',
                  }}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── Colors Section ─── */}
      <div style={{ marginBottom: 'var(--space-md)' }}>
        <label style={{ display: 'block', marginBottom: 6, fontWeight: 600, fontSize: '0.85rem' }}>Colors</label>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
          <input
            value={newColorName}
            onChange={(e) => setNewColorName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addColor();
              }
            }}
            placeholder="Color name (e.g. Red, Black, Emerald Green)"
            style={{
              flex: 1,
              padding: '7px 10px',
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              fontSize: '0.825rem',
            }}
          />
          <button
            type="button"
            onClick={addColor}
            disabled={!newColorName.trim()}
            style={{
              padding: '7px 14px',
              background: '#0E8A44',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              fontSize: '0.825rem',
              fontWeight: 600,
              cursor: newColorName.trim() ? 'pointer' : 'not-allowed',
              opacity: newColorName.trim() ? 1 : 0.6,
            }}
          >
            + Add Color
          </button>
        </div>

        {value.colors.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {value.colors.map((cv, i) => (
              <div
                key={i}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '120px 1fr 100px 80px 30px',
                  gap: 6,
                  alignItems: 'center',
                  padding: '6px 8px',
                  background: 'var(--color-surface)',
                  borderRadius: 6,
                  fontSize: '0.8rem',
                  border: '1px solid #e2e8f0',
                }}
              >
                <span style={{ fontWeight: 600 }}>{cv.name}</span>
                <input
                  value={cv.sku}
                  onChange={(e) => updateColor(i, 'sku', e.target.value)}
                  placeholder="SKU (auto if empty)"
                  style={{ padding: '4px 6px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem' }}
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={cv.priceOverride}
                  onChange={(e) => updateColor(i, 'priceOverride', e.target.value)}
                  placeholder={`৳${basePrice}`}
                  style={{ padding: '4px 6px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem' }}
                />
                <input
                  type="number"
                  min={0}
                  value={cv.stock}
                  onChange={(e) => updateColor(i, 'stock', parseInt(e.target.value) || 0)}
                  placeholder="Qty"
                  style={{ padding: '4px 6px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem' }}
                />
                <button
                  type="button"
                  onClick={() => removeColor(i)}
                  style={{
                    width: 24,
                    height: 24,
                    background: 'var(--color-danger)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 4,
                    cursor: 'pointer',
                    fontSize: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ─── Preview ─── */}
      {hasAnyVariants && (
        <div style={{ marginTop: 'var(--space-sm)', paddingTop: 10, borderTop: '1px dashed var(--color-border)' }}>
          <p style={{ fontSize: '0.8rem', fontWeight: 600, marginBottom: 4 }}>
            Variant Preview ({variantPreview.length} generated combinations):
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
            {variantPreview.map((v, i) => (
              <span
                key={i}
                style={{
                  padding: '3px 8px',
                  background: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: 4,
                  fontSize: '0.72rem',
                  fontFamily: 'monospace',
                }}
              >
                {v.name} ({v.sku})
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
