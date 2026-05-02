const config = {
  NORMAL:    { label: 'ปกติ',     className: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  WARNING:   { label: 'เตือน',    className: 'bg-amber-50  text-amber-700  border-amber-200'  },
  HIGH_RISK: { label: 'เสี่ยงสูง', className: 'bg-red-50    text-red-700    border-red-200'    },
};

export default function RiskBadge({ level, size = 'sm' }) {
  const { label, className } = config[level] ?? config.NORMAL;
  const sizeClass = size === 'lg' ? 'text-sm px-3 py-1' : 'text-xs px-2.5 py-0.5';
  return (
    <span className={`inline-flex items-center font-semibold rounded-full border ${sizeClass} ${className}`}>
      <span className={`mr-1.5 w-1.5 h-1.5 rounded-full inline-block ${
        level === 'NORMAL' ? 'bg-emerald-500' :
        level === 'WARNING' ? 'bg-amber-500' : 'bg-red-500'
      }`} />
      {label}
    </span>
  );
}
