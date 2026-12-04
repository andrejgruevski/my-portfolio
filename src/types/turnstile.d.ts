export {};

declare global {
  interface TurnstileRenderOptions {
    sitekey: string;
    action?: string;
    theme?: 'light' | 'dark' | 'auto';
    appearance?: 'always' | 'execute' | 'interaction-only';
    size?: 'normal' | 'compact' | 'flexible';
    callback?: (token: string) => void;
    'expired-callback'?: () => void;
    'error-callback'?: (errorCode?: string) => void;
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
