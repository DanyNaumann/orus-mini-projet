import { css, type Theme } from '@emotion/react';
import styled from '@emotion/styled';

export const Stack = styled.div<{
  gap?: number;
  direction?: 'row' | 'column';
  align?: string;
  justify?: string;
  wrap?: boolean;
}>`
  display: flex;
  flex-direction: ${({ direction = 'column' }) => direction};
  gap: ${({ theme, gap = 3 }) => theme.spacing(gap)};
  align-items: ${({ align }) => align ?? 'stretch'};
  justify-content: ${({ justify }) => justify ?? 'flex-start'};
  flex-wrap: ${({ wrap }) => (wrap ? 'wrap' : 'nowrap')};
`;

export const Card = styled.div`
  background: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radius.md};
  padding: ${({ theme }) => theme.spacing(5)};
`;

export const Button = styled.button<{ variant?: 'primary' | 'secondary' | 'danger' | 'ghost' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing(2)};
  border-radius: ${({ theme }) => theme.radius.sm};
  padding: ${({ theme }) => theme.spacing(2)} ${({ theme }) => theme.spacing(3)};
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  transition:
    background 0.15s,
    border-color 0.15s,
    color 0.15s;
  white-space: nowrap;

  ${({ theme, variant = 'secondary' }) => {
    switch (variant) {
      case 'primary':
        return css`
          background: ${theme.colors.primary};
          color: #fff;
          border: 1px solid ${theme.colors.primary};
          &:hover:not(:disabled) {
            background: ${theme.colors.primaryHover};
            border-color: ${theme.colors.primaryHover};
          }
        `;
      case 'danger':
        return css`
          background: ${theme.colors.surface};
          color: ${theme.colors.danger};
          border: 1px solid ${theme.colors.border};
          &:hover:not(:disabled) {
            background: ${theme.colors.danger};
            color: #fff;
            border-color: ${theme.colors.danger};
          }
        `;
      case 'ghost':
        return css`
          background: transparent;
          color: ${theme.colors.text};
          border: 1px solid transparent;
          &:hover:not(:disabled) {
            background: ${theme.colors.surfaceAlt};
          }
        `;
      default:
        return css`
          background: ${theme.colors.surface};
          color: ${theme.colors.text};
          border: 1px solid ${theme.colors.border};
          &:hover:not(:disabled) {
            background: ${theme.colors.surfaceAlt};
            border-color: ${theme.colors.borderStrong};
          }
        `;
    }
  }}

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const inputBase = (theme: Theme) => css`
  background: ${theme.colors.surface};
  color: ${theme.colors.text};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  padding: ${theme.spacing(2)} ${theme.spacing(3)};
  font-size: 13px;
  transition:
    border-color 0.15s,
    box-shadow 0.15s;

  &:focus {
    outline: none;
    border-color: ${theme.colors.primary};
  }

  &:disabled {
    background: ${theme.colors.surfaceAlt};
    color: ${theme.colors.textSubtle};
    cursor: not-allowed;
  }
`;

export const Input = styled.input(({ theme }) => inputBase(theme));
export const Textarea = styled.textarea(({ theme }) => [
  inputBase(theme),
  css`
    resize: vertical;
    min-height: 72px;
    line-height: 1.5;
  `,
]);
export const Select = styled.select(({ theme }) => inputBase(theme));

const FieldRoot = styled.label`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing(1)};
`;

const FieldLabel = styled.span`
  font-size: 12px;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <FieldRoot>
      <FieldLabel>{label}</FieldLabel>
      {children}
    </FieldRoot>
  );
}

export const Badge = styled.span<{ tone?: 'success' | 'danger' | 'muted' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  padding: 2px ${({ theme }) => theme.spacing(2)};
  font-size: 11px;
  font-weight: 500;
  border-radius: 999px;

  ${({ theme, tone = 'muted' }) => {
    const palette = {
      success: { bg: '#DCFCE7', fg: '#15803D' },
      danger: { bg: '#FEE2E2', fg: '#B91C1C' },
      warning: { bg: '#FEF3C7', fg: '#A16207' },
      muted: { bg: theme.colors.surfaceAlt, fg: theme.colors.textMuted },
    }[tone];
    return css`
      background: ${palette.bg};
      color: ${palette.fg};
    `;
  }}
`;

export const ErrorBanner = styled.div`
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #b91c1c;
  padding: ${({ theme }) => theme.spacing(2)} ${({ theme }) => theme.spacing(3)};
  border-radius: ${({ theme }) => theme.radius.sm};
  font-size: 13px;
`;

export const Muted = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Heading = styled.h1`
  font-size: 24px;
  font-weight: 600;
  letter-spacing: -0.015em;
`;

export const Subheading = styled.h2`
  font-size: 16px;
  font-weight: 600;
`;
