export {};

declare global {
  interface TurnstileRenderOptions {
    sitekey: string;
    action?: string;
    theme?: 'light' | 'dark' | 'auto';
    appearance?: 'always' | 'execute' | 'interaction-only';
    size?: 'normal' | 'compact' | 'flexible';
    retry?: 'auto' | 'never';
    'refresh-expired'?: 'auto' | 'manual' | 'never';
    callback?: (token: string) => void;
    'expired-callback'?: () => void;
    'error-callback'?: (errorCode?: string) => void;
    'timeout-callback'?: () => void;
    'unsupported-callback'?: () => void;
    'before-interactive-callback'?: () => void;
    'after-interactive-callback'?: () => void;
  }

  interface TurnstileApi {
    render: (container: string | HTMLElement, options: TurnstileRenderOptions) => string;
    reset: (widgetId?: string) => void;
    remove: (widgetId?: string) => void;
  }

  interface Window {
    turnstile?: TurnstileApi;
  }
}
