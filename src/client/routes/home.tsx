import { Link } from '@tanstack/react-router';
import { Card, Heading, Muted, Stack } from '@client/components/ui';

export function HomePage() {
  return (
    <Card>
      <Stack gap={3}>
        <Heading>Orus</Heading>
        <Muted>Gestion de contrats d'assurance.</Muted>
        <div>
          <Link to="/contrats">Voir les contrats →</Link>
        </div>
      </Stack>
    </Card>
  );
}
