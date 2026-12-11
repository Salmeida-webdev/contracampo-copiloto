# Contracampo Copiloto

Aplicação interna para classificar solicitações, localizar artigos de suporte e preparar respostas com fontes rastreáveis. A equipe revisa, edita e decide se aprova cada sugestão. Nenhuma resposta é aprovada ou enviada automaticamente.

## Visão geral

- Interface estática em `dist/`, preparada para publicação em `https://contracampocopiloto.netlify.app`.
- Código-fonte no repositório público [Salmeida-webdev/contracampo-copiloto](https://github.com/Salmeida-webdev/contracampo-copiloto).
- API no Cloudflare Worker `contracampo-copiloto-api`.
- Dados, sessões e trilha de auditoria no Cloudflare D1 `contracampo-copiloto-prod`.
- Geração de sugestões no servidor pelo Workers AI; a chave e os bindings não ficam no navegador.
- Artigos, categorias, palavras-chave, solicitações e eventos de exemplo são fictícios.

## Executar localmente

Requer Node.js 18 ou superior. A interface não precisa de dependências de terceiros:

```bash
npm run dev
```

Abra `http://127.0.0.1:5173`. Para acessar a API remota, use uma origem local autorizada no Worker.

```bash
npm run check
```

O comando valida a sintaxe do Worker, da interface e do servidor local.

## Cloudflare

O banco de produção já existe e contém as migrações `0001_init.sql`, `0002_accounts_and_knowledge.sql` e `0003_manual_sent_tracking.sql`. Não apague o banco nem crie outro para publicar a interface. Em uma instalação nova, confira a conta e o ID do banco antes de executar migrações remotas.

`AUTH_SETUP_TOKEN` é um segredo do Worker. Não salve esse valor em arquivos do projeto, no repositório, no HTML ou no JavaScript. A configuração inicial cria a primeira conta administradora uma única vez; depois disso, a chave deixa de ser aceita.

Para publicar mudanças no Worker com Wrangler, autentique-se na conta Cloudflare correta, confirme o nome `contracampo-copiloto-api` e execute:

```bash
npx wrangler deploy
```

O limite diário configurado no Worker é de 5.000 neurônios, com reserva interna de segurança. O aplicativo bloqueia novas chamadas ao alcançar o limite local e não altera o plano nem solicita upgrade. A cota gratuita de Workers AI é compartilhada com os demais Workers da conta.

## Netlify

O site publica a pasta `dist/`; não há etapa de compilação nem segredos de build. O comando `npm run check` é executado durante a publicação para detectar erros de sintaxe. Os arquivos de cabeçalho em `dist/_headers` definem a CSP, proteções do navegador e cache: o HTML e o código da aplicação são revalidados, enquanto os arquivos de mídia locais podem ser armazenados por um ano.

A CSP autoriza somente o JavaScript da própria aplicação e impede execução de scripts inline. Isso também bloqueia o script inline usado pelo selo “Powered by Netlify”, sem precisar alterar o HTML depois do deploy ou liberar scripts inline. Fontes Google, imagens Unsplash usadas pela interface e a API Cloudflare estão listadas explicitamente nas diretivas correspondentes.

O projeto não precisa de variáveis de ambiente na Netlify: a URL pública da API não é uma chave secreta. As sessões são autenticadas pelo Worker e armazenadas no D1.

## Autenticação e permissões

- Cada membro usa sua própria conta; o papel vem do cadastro no D1, nunca de um valor enviado pelo navegador.
- A primeira conta administradora é criada uma única vez com o segredo `AUTH_SETUP_TOKEN` do Worker.
- Administradores podem criar contas, suspender acessos, encerrar sessões e redefinir senhas. Cada pessoa pode alterar a própria senha.
- Senhas são armazenadas com PBKDF2-SHA-256 e salt aleatório. Sessões usam cookie `HttpOnly`, `Secure`, `SameSite=None` e `Partitioned`, com validade de 12 horas.
- O Worker limita tentativas de login e aceita somente a origem Netlify do projeto e as duas origens locais previstas.

## Busca, fontes e revisão humana

1. A busca considera somente artigos publicados e compara assunto e descrição com título, resumo, palavras-chave e conteúdo.
2. A recuperação ordena os artigos por relevância e envia até três trechos ao modelo.
3. Sem fonte adequada, o sistema informa que a base não é suficiente e não chama a IA.
4. A instrução do modelo limita a resposta às fontes recuperadas. O servidor valida as referências antes de guardar o rascunho.
5. Fontes, trechos, sugestão, revisão e decisão da equipe são mantidos no histórico.
6. A opção “marcar como enviada” registra uma confirmação manual da equipe; não envia e-mail ou mensagem.

A categoria e a prioridade são sugeridas por regras determinísticas e podem ser alteradas pela pessoa atendente. Assuntos sem correspondência são encaminhados para “Outros e orientação”. Casos de risco, indisponibilidade ampla ou possível comprometimento recebem prioridade maior para revisão humana.

## Dados de demonstração e uso responsável

Solicitações, artigos, categorias, atores e eventos semeados são fictícios e não contêm informações pessoais reais. Os endereços de e-mail criados pelo administrador são contas operacionais necessárias para login e permanecem no D1. Não use relatos de clientes reais nesta demonstração.

A IA apenas sugere, sempre baseada nos artigos recuperados. A equipe verifica as fontes, edita ou rejeita o texto e decide o que será enviado.

## Desempenho e responsividade

O site é estático, sem dependências de interface em execução. A imagem de destaque da landing page é WebP local e leve; imagens editoriais dos artigos carregam sob demanda. A interface usa breakpoints para desktop, tablet e celular, inclui navegação móvel fixa, áreas de toque ampliadas, safe areas e redução de movimento quando solicitada pelo sistema. A tela de login ocupa a janela disponível sem rolagem vertical e tem ajustes para alturas menores.
