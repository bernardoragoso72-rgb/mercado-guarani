# Mercado Guarani — catálogo digital

Site de catálogo do Mercado Guarani com painel administrativo.

- **Site:** a página inicial deste endereço.
- **Painel:** acrescente `/admin/` ao endereço do site.

Os dados (produtos, categorias, aparência), o login do painel e as fotos ficam no **Supabase**.
Este repositório só tem os arquivos do site, publicados pelo **GitHub Pages**.

## Arquivos importantes

- `config.js`: endereço e chave pública do projeto Supabase. A chave aqui é a pública ("anon"/"publishable"),
  feita para ficar no navegador. Nunca coloque a chave secreta (`service_role` / `secret`).
- `setup.sql`: cria o banco no Supabase (tabelas, regras de segurança, pasta de fotos, categorias e produtos de exemplo).
  Rode no Supabase em **SQL Editor**. Antes, troque `SEU-EMAIL@exemplo.com` pelo e-mail do administrador.

## Plano grátis do Supabase

Se o projeto ficar 7 dias sem nenhum acesso, o Supabase pausa o projeto e o site para de mostrar os produtos.
Para voltar: entre em supabase.com, abra o projeto e clique em **Restore project**. Nada é perdido.
