'use client';

import type { ReactNode } from 'react';

interface Props {
  title: string;
  subtitle?: string;
  collapsed: boolean;
  onToggle: () => void;
  badge?: ReactNode;
  actions?: ReactNode;
}

export default function SectionHeader({ title, subtitle, collapsed, onToggle, badge, actions }: Props) {
  return (
    <div className="section-head">
      <div className="section-title-group">
        <button
          type="button"
          className="section-title-btn"
          onClick={onToggle}
          aria-expanded={!collapsed}
        >
          <h2>{title}</h2>
          {badge}
        </button>
        {!collapsed && subtitle && <p className="section-subtitle">{subtitle}</p>}
      </div>

      <div className="section-controls">
        {!collapsed && actions}
        <button
          type="button"
          className="collapse-btn"
          onClick={onToggle}
          aria-expanded={!collapsed}
          aria-label={collapsed ? `Expand ${title}` : `Collapse ${title}`}
        >
          <span className="collapse-chevron" data-collapsed={collapsed} aria-hidden="true">
            <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
              <path
                d="M2.5 7.5L6 4L9.5 7.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </span>
          <span>{collapsed ? 'Show' : 'Hide'}</span>
        </button>
      </div>
    </div>
  );
}
