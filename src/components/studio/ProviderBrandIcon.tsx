import type { BrandInterfaceKey } from '../../shared/modelThemes';

export function ProviderBrandIcon({
  brandKey,
  className = 'h-5 w-5',
}: {
  brandKey: BrandInterfaceKey;
  className?: string;
}) {
  switch (brandKey) {
    case 'claude':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <path
            d="M12 2.5v19M4.2 7l15.6 10M19.8 7 4.2 17M7.5 3.6l9 16.8M16.5 3.6l-9 16.8"
            stroke="#C96442"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        </svg>
      );
    case 'openai':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.75" />
          <path
            d="M12 3.5c2.6 2.1 4.2 5.2 4.2 8.5s-1.6 6.4-4.2 8.5M12 3.5C9.4 5.6 7.8 8.7 7.8 12s1.6 6.4 4.2 8.5M4.6 8.2h14.8M4.6 15.8h14.8"
            stroke="currentColor"
            strokeWidth="1.4"
          />
        </svg>
      );
    case 'gemini':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
          <path
            fill="#1A73E8"
            d="M12 2c1.1 5.2 4.8 8.9 10 10-5.2 1.1-8.9 4.8-10 10-1.1-5.2-4.8-8.9-10-10 5.2-1.1 8.9-4.8 10-10Z"
          />
        </svg>
      );
    case 'deepseek':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <path
            d="M3.5 13.5c2.2-4.4 6.5-7 11.4-6.3 2.5.4 4.6 1.7 5.6 3.7-2.2.2-3.8 1.5-4.4 3.4-.6 2-2.6 3.4-5.4 3.4-3.2 0-5.8-1.6-7.2-4.2Z"
            fill="#4D6BFE"
          />
          <circle cx="14.5" cy="10.8" r="1.1" fill="#FFFFFF" />
        </svg>
      );
    case 'qwen':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <polygon
            points="12,2.5 20.2,7.2 20.2,16.8 12,21.5 3.8,16.8 3.8,7.2"
            stroke="#4F46E5"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <circle cx="12" cy="12" r="3" fill="#4F46E5" />
        </svg>
      );
    case 'glm':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <rect x="4" y="4" width="16" height="16" rx="4" stroke="#0284C7" strokeWidth="2" />
          <path d="M8.5 12h7M12 8.5v7" stroke="#0284C7" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'kimi':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <path
            d="M15.5 4.2A8 8 0 1 0 19.8 16a7 7 0 0 1-4.3-11.8Z"
            fill="currentColor"
          />
        </svg>
      );
    case 'minimax':
      return (
        <svg viewBox="0 0 24 24" className={className} aria-hidden="true" fill="none">
          <path
            d="M4 17V7l4.8 6L12 8.8 15.2 13 20 7v10"
            stroke="#2563EB"
            strokeWidth="2.1"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
  }
}

export function GoogleOfficialLogo({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  );
}
