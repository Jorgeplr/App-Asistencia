import { useQuery } from '@tanstack/react-query';

import { me } from '@/shared/api/endpoints';

import { useAuthStore } from './store';

/** Consulta `GET /me` y sincroniza el empleado en el store de auth (que decide la navegación). */
export function useMe() {
  const signedIn = useAuthStore((s) => s.status === 'signedIn');
  const setEmployee = useAuthStore((s) => s.setEmployee);
  return useQuery({
    queryKey: ['me'],
    queryFn: async () => {
      const employee = await me();
      setEmployee(employee);
      return employee;
    },
    enabled: signedIn,
    staleTime: 30_000,
  });
}
