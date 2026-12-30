'use client';

import React, { useEffect } from 'react';
import { TR_PROVINCES_SORTED, matchProvince } from '@/lib/utils/turkeyProvinces';

/**
 * İl seçimi: 81 il alfabetik listede. Kayıtlı adresten gelen serbest yazım (ör. "istanbul") resmi ada çevrilir,
 * böylece kargo (Navlungo il eşleşmesi) ve fatura için il adı her zaman doğru biçimde gider.
 */
export function ProvinceSelect({
  value,
  onChange,
  className,
  required,
  id,
  name = 'address-level1',
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
  required?: boolean;
  id?: string;
  name?: string;
}) {
  const canonical = matchProvince(value);

  // Önceden doldurulmuş değer listeyle birebir değilse resmi ada çevir
  useEffect(() => {
    if (value && canonical && canonical !== value) onChange(canonical);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <select
      id={id}
      required={required}
      name={name}
      autoComplete="address-level1"
      value={canonical || ''}
      onChange={(e) => onChange(e.target.value)}
      className={className}
    >
      <option value="" disabled>
        İl seçiniz
      </option>
      {TR_PROVINCES_SORTED.map((p) => (
        <option key={p} value={p}>
          {p}
        </option>
      ))}
    </select>
  );
}
