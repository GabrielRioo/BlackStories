# O Que Aconteceu?

## Catálogo local

As cinco edições e suas 250 cartas ficam versionadas em `lib/catalog-data.json`. A página inicial, a biblioteca, os enigmas, as soluções e o progresso individual não dependem do Supabase.

O progresso de cartas concluídas é salvo em `localStorage` na chave `black-stories:completed-cards`. Nome, nascimento e ícone do jogador são salvos em `black-stories:player-profile`.

Quando as migrations forem alteradas, o catálogo pode ser conferido ou regenerado com:

```bash
node scripts/export-static-catalog.mjs
```

O código administrativo e as integrações antigas com Supabase foram preservados para possível uso futuro.

## Acesso ao jogo

Jogadores não precisam criar conta nem informar e-mail ou senha. A navegação e o multiplayer não iniciam conexão com o Supabase.

## Multiplayer ponto a ponto

As salas usam WebRTC por meio do Trystero. O navegador do anfitrião é a fonte de verdade e valida entrada, início, rodada, narrador, vencedor e chat. Os convidados recebem uma versão do estado que omite a solução enquanto não forem narradores. O código da sala também participa da criptografia da descoberta entre pares.

- Não há banco de dados de salas.
- O anfitrião precisa manter a página aberta; se ele sair, a sala termina.
- Códigos, tokens e mensagens não são colocados na URL.
- Cada mudança válida incrementa uma versão interna.
- Comandos têm identificadores únicos e são deduplicados pelo anfitrião.
- Reentrada usa uma identidade e um token imprevisíveis armazenados localmente.
- O histórico local de cartas vistas é enviado ao anfitrião para evitar cartas conhecidas.

A descoberta inicial usa relays públicos Nostr; depois da conexão, os dados trafegam diretamente e de forma criptografada entre os navegadores. Algumas redes corporativas ou CGNAT muito restritivas podem exigir um servidor TURN no futuro.

No painel do Supabase, habilite **Authentication > Providers > Anonymous Sign-Ins**. As migrações existentes tratam usuários anônimos como usuários autenticados e criam o perfil necessário automaticamente.

As migrations e a política `015_public_published_editions.sql` permanecem no repositório apenas como legado e opção de restauração futura. O catálogo usado pela interface agora é o arquivo local.

## Administração

O botão **ADMIN** abre o único login visível do site. O acesso exige uma conta de e-mail/senha do Supabase cujo perfil tenha `is_admin = true`:

```sql
update public.profiles
set is_admin = true
where id = '<id-do-usuario-admin>';
```

Uma senha única implementada apenas no frontend não seria segura, pois ficaria exposta no navegador. É possível criar uma autenticação administrativa própria no servidor, mas isso ainda exigiria armazenamento seguro de senha, cookies de sessão, proteção CSRF e controle de tentativas. Para este projeto, manter o Supabase Auth exclusivamente para administradores é a opção mais simples e segura.

## Desenvolvimento

```bash
npm run dev
```
