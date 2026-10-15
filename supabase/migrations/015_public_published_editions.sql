-- A lista de baralhos pode aparecer antes de a sessão anônima terminar de iniciar.
-- Apenas metadados de edições publicadas ficam públicos; cartas, soluções, salas e
-- operações multiplayer continuam protegidas pelas políticas existentes.
drop policy if exists "published editions readable anonymously" on public.editions;

create policy "published editions readable anonymously"
on public.editions
for select
to anon
using (status = 'published');

grant select on public.editions to anon;

notify pgrst, 'reload schema';
