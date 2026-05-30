import styled from '@emotion/styled';
import { Link } from '@tanstack/react-router';
import type { ReactNode } from 'react';

const Shell = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
`;

const Header = styled.header`
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  background: ${({ theme }) => theme.colors.surface};
`;

const Inner = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  padding: ${({ theme }) => theme.spacing(3)} ${({ theme }) => theme.spacing(6)};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing(8)};
`;

const Brand = styled(Link)`
  font-size: 15px;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.text};

  &:hover {
    text-decoration: none;
  }
`;

const Nav = styled.nav`
  display: flex;
  gap: ${({ theme }) => theme.spacing(5)};
`;

const NavLink = styled(Link)`
  font-size: 13px;
  color: ${({ theme }) => theme.colors.textMuted};
  font-weight: 400;

  &:hover {
    color: ${({ theme }) => theme.colors.text};
    text-decoration: none;
  }

  &.is-active {
    color: ${({ theme }) => theme.colors.text};
    font-weight: 500;
  }
`;

const ACTIVE_PROPS = { className: 'is-active' } as const;

const Main = styled.main`
  flex: 1;
  max-width: 1200px;
  width: 100%;
  margin: 0 auto;
  padding: ${({ theme }) => theme.spacing(8)} ${({ theme }) => theme.spacing(6)};
`;

export function RootLayout({ children }: { children: ReactNode }) {
  return (
    <Shell>
      <Header>
        <Inner>
          <Brand to="/">Orus</Brand>
          <Nav>
            <NavLink to="/" activeProps={ACTIVE_PROPS} activeOptions={{ exact: true }}>
              Accueil
            </NavLink>
            <NavLink to="/contrats" activeProps={ACTIVE_PROPS}>
              Contrats
            </NavLink>
            <NavLink to="/devis" activeProps={ACTIVE_PROPS}>
              Devis
            </NavLink>
            <NavLink to="/actuariat" activeProps={ACTIVE_PROPS}>
              Actuariat
            </NavLink>
          </Nav>
        </Inner>
      </Header>
      <Main>{children}</Main>
    </Shell>
  );
}
