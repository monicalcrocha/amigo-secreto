# Amigo Secreto 🎁

Um site privado para fazer o amigo secreto (Secret Santa) em família, com um elfo a tratar de tudo.

- **Sorteio às cegas** com regras: grupos de pessoas que não se tiram entre si, sem pares mútuos (A→B e B→A) e, se possível, sem repetir o par do ano anterior. Nem quem administra vê os pares.
- **Revelação animada:** o elfo entrega um presente que se abre e mostra a pessoa sorteada.
- **Lista de ideias** com valor aconselhado (aviso, não bloqueio), e uma **ficha** com tamanhos, gostos e alergias.
- **Perguntas anónimas** a quem te calhou.
- **Quem falta jogar**, com contagem decrescente até ao dia da troca.
- **Revelação final** de quem deu a quem, numa data à escolha.
- **Emails:** aviso do sorteio, lembretes, resumo diário de novidades e códigos de login.
- **Login sem password:** código de 6 dígitos por email, só para os emails da lista.
- **PT/EN**, desenhado primeiro para telemóvel, e reutilizável todos os anos ("Nova edição").

Feito com Cloudflare Workers, D1 (base de dados) e Resend (emails), sem frameworks.

## Testar no computador

```bash
npm install
cp wrangler.example.jsonc wrangler.jsonc
cp scripts/seed.example.sql scripts/seed.sql
echo "DEV_MODE=1" > .dev.vars
npm run db:local
npm run dev
```

Abre http://localhost:8787. Em modo local aparece no canto a caixa **"Ver como"**, para experimentar o site como qualquer pessoa. A pessoa com id 1 é a admin. Os emails não são enviados: aparecem no terminal, incluindo os códigos de login.

## Publicar

1. **Configuração:** em `wrangler.jsonc` preenche o domínio, o remetente dos emails, o email de quem administra (`ADMIN_EMAILS`) e o nome de quem organiza (`ORGANIZER_PT`, por exemplo "a Ana"; `ORGANIZER_EN`, por exemplo "Ana").
2. **Base de dados:**
   ```bash
   npx wrangler login
   npx wrangler d1 create amigo-secreto
   ```
   Copia o `database_id` para `wrangler.jsonc`, põe as tuas pessoas e regras em `scripts/seed.sql` e corre:
   ```bash
   npm run db:remote
   ```
3. **Emails (Resend):** cria uma conta em resend.com, adiciona o teu domínio e cria uma API key com permissão de envio:
   ```bash
   npx wrangler secret put RESEND_API_KEY
   ```
4. **Publicar:**
   ```bash
   npm run deploy
   ```

Na página **Admin**: confirma os emails, carrega as fotos, usa **Testar sorteio**, depois **Fazer sorteio** e **Avisar todos**.

## Estrutura

- `src/worker.ts`: API, sorteio, lembretes e resumo diário
- `src/auth.ts`: login por código de email
- `src/draw.ts`: algoritmo do sorteio com restrições
- `src/email.ts`: emails (PT/EN)
- `public/`: o site (HTML, CSS e JavaScript sem frameworks), com o elfo em `elf.js`
- `migrations/`: estrutura da base de dados
