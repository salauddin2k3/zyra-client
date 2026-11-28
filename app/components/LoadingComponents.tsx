'use client';

import React from 'react';

/**
 * Branded Emerald Dual-Ring Spinner (#0E8A44)
 * Used for detail views, initial form loading, and inline actions.
 */
interface BrandedSpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  label?: string;
  className?: string;
  color?: string;
}

export function BrandedSpinner({
  size = 'md',
  label,
  className = '',
  color = '#0E8A44',
}: BrandedSpinnerProps) {
  const sizeClasses = {
    sm: 'w-4 h-4 border-2',
    md: 'w-7 h-7 border-[3px]',
    lg: 'w-11 h-11 border-4',
  };

  return (
    <div className={`flex flex-col items-center justify-center gap-3 ${className}`}>
      <div
        className={`${sizeClasses[size]} rounded-full animate-spin`}
        style={{
          borderColor: '#D8EFE2',
          borderTopColor: color,
        }}
        role="status"
        aria-label={label || 'Loading...'}
      />
      {label && (
        <span className="text-sm font-semibold text-gray-600 tracking-tight select-none">
          {label}
        </span>
      )}
    </div>
  );
}

/**
 * Compact inline spinner for submitting action buttons (White spinner)
 */
export function ButtonSpinner({ className = '' }: { className?: string }) {
  return (
    <span
      className={`inline-block w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin shrink-0 ${className}`}
      aria-hidden="true"
    />
  );
}

/**
 * Full page / section loading container with Branded Emerald Dual-Ring Spinner
 */
export function PageLoadingState({
  label = 'তথ্য লোড হচ্ছে...',
  minHeight = 'min-h-[50vh]',
}: {
  label?: string;
  minHeight?: string;
}) {
  return (
    <div className={`w-full ${minHeight} flex items-center justify-center py-12 px-4`}>
      <BrandedSpinner size="lg" label={label} />
    </div>
  );
}

/**
 * Product Card Skeleton for Storefront (Home, All Products, Combos, Categories)
 * Matches exact dimensions and layout of Storefront product & combo cards to ensure zero layout shift.
 */
export function ProductCardSkeleton() {
  return (
    <div className="bg-white rounded-xl border border-gray-100/90 p-3 flex flex-col justify-between animate-pulse shadow-sm h-full">
      <div>
        {/* Image Box */}
        <div className="w-full aspect-square bg-gray-200/80 rounded-lg mb-3" />

        {/* Category Pill */}
        <div className="w-16 h-3 bg-gray-200/80 rounded-full mb-2" />

        {/* Title Container (2 Lines) */}
        <div className="h-[44px] flex flex-col justify-center gap-1.5 mb-2">
          <div className="w-full h-3.5 bg-gray-200/80 rounded" />
          <div className="w-2/3 h-3.5 bg-gray-200/80 rounded" />
        </div>

        {/* Price Tag */}
        <div className="w-24 h-5 bg-gray-200/80 rounded-md mb-3" />
      </div>

      {/* Dual Stacked Buttons */}
      <div className="flex flex-col gap-2 pt-2 border-t border-gray-50">
        <div className="w-full h-9 bg-gray-200/80 rounded-lg" />
        <div className="w-full h-9 bg-gray-200/70 rounded-lg" />
      </div>
    </div>
  );
}

/**
 * Product Grid Skeleton (5-col or responsive grid)
 */
export function ProductGridSkeleton({ count = 5 }: { count?: number }) {
  return (
    <>
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </>
  );
}

/**
 * Admin Table Skeleton
 * Replaces raw "Loading..." text on tables with zero layout jump
 */
export function AdminTableSkeleton({
  rows = 6,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  return (
    <div className="bg-white rounded-xl border border-gray-200/80 p-5 shadow-sm animate-pulse space-y-4">
      {/* Top Search & Filter Bar Skeleton */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-gray-100">
        <div className="w-64 h-9 bg-gray-200/80 rounded-lg" />
        <div className="flex gap-2">
          <div className="w-28 h-9 bg-gray-200/80 rounded-lg" />
          <div className="w-24 h-9 bg-gray-200/80 rounded-lg" />
        </div>
      </div>

      {/* Table Headers */}
      <div className="grid grid-cols-12 gap-4 py-2 bg-gray-50/80 rounded-lg px-3">
        {Array.from({ length: columns }).map((_, i) => (
          <div
            key={i}
            className={`h-4 bg-gray-200/80 rounded ${
              i === 0 ? 'col-span-4' : i === columns - 1 ? 'col-span-2' : 'col-span-2'
            }`}
          />
        ))}
      </div>

      {/* Table Rows */}
      <div className="space-y-3 pt-1">
        {Array.from({ length: rows }).map((_, r) => (
          <div
            key={r}
            className="grid grid-cols-12 gap-4 items-center p-3 rounded-lg border border-gray-100 bg-white"
          >
            {/* Primary Col with Thumbnail & Title */}
            <div className="col-span-4 flex items-center gap-3">
              <div className="w-10 h-10 bg-gray-200/80 rounded-lg shrink-0" />
              <div className="space-y-1.5 flex-1">
                <div className="w-3/4 h-3.5 bg-gray-200/80 rounded" />
                <div className="w-1/2 h-3 bg-gray-200/60 rounded" />
              </div>
            </div>

            {/* Other columns */}
            {Array.from({ length: columns - 2 }).map((_, c) => (
              <div key={c} className="col-span-2">
                <div className="w-20 h-3.5 bg-gray-200/80 rounded" />
              </div>
            ))}

            {/* Action buttons */}
            <div className="col-span-2 flex items-center justify-end gap-2">
              <div className="w-8 h-8 bg-gray-200/80 rounded-lg" />
              <div className="w-8 h-8 bg-gray-200/80 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * Admin Form Skeleton for single settings/form views
 */
export function AdminFormSkeleton({ title = 'Loading...' }: { title?: string }) {
  return (
    <div className="bg-white rounded-xl border border-gray-200/80 p-6 shadow-sm animate-pulse space-y-6 max-w-4xl">
      <div className="flex items-center gap-3 pb-4 border-b border-gray-100">
        <div className="w-9 h-9 bg-gray-200/80 rounded-lg" />
        <div className="w-48 h-5 bg-gray-200/80 rounded" />
      </div>

      <div className="space-y-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="space-y-2">
            <div className="w-32 h-4 bg-gray-200/80 rounded" />
            <div className="w-full h-10 bg-gray-100 rounded-lg border border-gray-200/50" />
          </div>
        ))}
      </div>

      <div className="pt-4 border-t border-gray-100 flex justify-end gap-3">
        <div className="w-24 h-10 bg-gray-200/80 rounded-xl" />
        <div className="w-32 h-10 bg-emerald-100/70 rounded-xl" />
      </div>
    </div>
  );
}
