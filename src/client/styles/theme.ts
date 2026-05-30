import { css } from '@emotion/react';

export const theme = {
  colors: {
    bg: '#FAFAFA',
    surface: '#FFFFFF',
    surfaceAlt: '#F4F4F5',

    text: '#18181B',
    textMuted: '#71717A',
    textSubtle: '#A1A1AA',

    border: '#E4E4E7',
    borderStrong: '#D4D4D8',

    primary: '#18181B',
    primaryHover: '#27272A',

    success: '#16A34A',
    danger: '#DC2626',
    warning: '#CA8A04',
  },

  font: '"Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif',

  spacing: (n: number) => `${n * 4}px`,

  radius: {
    sm: '4px',
    md: '6px',
    lg: '8px',
  },

  shadow: {
    sm: '0 1px 2px rgba(0, 0, 0, 0.04)',
  },
} as const;

export type Theme = typeof theme;

declare module '@emotion/react' {
  export interface Theme {
    colors: typeof theme.colors;
    spacing: typeof theme.spacing;
    radius: typeof theme.radius;
    font: typeof theme.font;
    shadow: typeof theme.shadow;
  }
}

export const globalStyles = css`
  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  html,
  body,
  #root {
    height: 100%;
    margin: 0;
  }

  body {
    background: ${theme.colors.bg};
    color: ${theme.colors.text};
    font-family: ${theme.font};
    font-size: 14px;
    line-height: 1.5;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
  }

  h1,
  h2,
  h3,
  h4 {
    margin: 0;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  a {
    color: inherit;
    text-decoration: none;
  }

  a:hover {
    text-decoration: underline;
  }

  input,
  select,
  textarea,
  button {
    font-family: inherit;
  }
`;
