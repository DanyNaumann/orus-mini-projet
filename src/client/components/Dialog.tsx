import { useEffect, useRef, type ReactNode } from 'react';
import styled from '@emotion/styled';

const StyledDialog = styled.dialog<{ width: number }>`
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.text};
  border-radius: ${({ theme }) => theme.radius.lg};
  padding: 0;
  width: min(${({ width }) => width}px, 92vw);
  max-height: 90vh;
  overflow: hidden;
  box-shadow: 0 8px 32px rgba(0, 0, 0, 0.12);

  &::backdrop {
    background: rgba(0, 0, 0, 0.4);
  }
`;

const Header = styled.header`
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: ${({ theme }) => theme.spacing(4)} ${({ theme }) => theme.spacing(5)};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
`;

const Title = styled.div`
  font-size: 15px;
  font-weight: 600;
`;

const Body = styled.div`
  padding: ${({ theme }) => theme.spacing(5)};
  overflow-y: auto;
  max-height: calc(90vh - 60px);
`;

const CloseButton = styled.button`
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: 20px;
  cursor: pointer;
  padding: 0;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 4px;

  &:hover {
    background: ${({ theme }) => theme.colors.surfaceAlt};
    color: ${({ theme }) => theme.colors.text};
  }
`;

export function Dialog({
  open,
  onClose,
  title,
  children,
  width = 520,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  width?: number;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <StyledDialog ref={ref} width={width} onClose={onClose} onCancel={onClose}>
      <Header>
        <Title>{title}</Title>
        <CloseButton type="button" onClick={onClose} aria-label="Fermer">
          ×
        </CloseButton>
      </Header>
      <Body>{children}</Body>
    </StyledDialog>
  );
}
