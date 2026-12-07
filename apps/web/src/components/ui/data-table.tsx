'use client';

import {
  flexRender,
  getCoreRowModel,
  useReactTable,
  type ColumnDef,
} from '@tanstack/react-table';
import { useId } from 'react';

interface DataTableProps<TData> {
  caption: string;
  columns: ColumnDef<TData, unknown>[];
  data: TData[];
  emptyMessage?: string;
}

export function DataTable<TData>({
  caption,
  columns,
  data,
  emptyMessage = 'No records found.',
}: DataTableProps<TData>) {
  const captionId = useId();
  // eslint-disable-next-line react-hooks/incompatible-library
  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
  });

  const headers = table.getFlatHeaders();

  return (
    <div tabIndex={0} role="region" aria-labelledby={captionId} className="naffs-table-wrapper">
      <table className="naffs-table text-sm">
        <caption id={captionId} className="visually-hidden">
          {caption}
        </caption>
        <thead>
          {table.getHeaderGroups().map((headerGroup) => (
            <tr key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <th
                  key={header.id}
                  scope="col"
                  className="px-4 py-3 text-left text-xs font-bold uppercase tracking-wider text-[var(--brand-navy)]"
                >
                  {header.isPlaceholder
                    ? null
                    : flexRender(header.column.columnDef.header, header.getContext())}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.length === 0 ? (
            <tr>
              <td
                colSpan={Math.max(1, headers.length)}
                data-label="Status"
                className="px-4 py-8 text-center text-sm text-[var(--text-secondary)]"
              >
                {emptyMessage}
              </td>
            </tr>
          ) : (
            table.getRowModel().rows.map((row) => (
              <tr key={row.id} className="border-b border-slate-200 last:border-none hover:bg-slate-50/70">
                {row.getVisibleCells().map((cell) => {
                  const colHeader =
                    typeof cell.column.columnDef.header === 'string'
                      ? cell.column.columnDef.header
                      : cell.column.id;
                  return (
                    <td key={cell.id} data-label={colHeader} className="px-4 py-3 align-middle">
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  );
                })}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}
