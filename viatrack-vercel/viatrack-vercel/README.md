# ViaTrack no Vercel

O projeto usa HTML, CSS, JavaScript, Leaflet e OpenStreetMap. O Supabase cuida do login e dos dados cadastrados, incluindo fotos e permissões. O mapa inclui posições simuladas da frota de exemplo. Rastreadores físicos ainda precisam enviar telemetria para aparecer com posições reais.

## Publicar

1. Extraia o ZIP e envie os arquivos ao GitHub. Deixe `package.json` e `vercel.json` na raiz do repositório. Inclua também os arquivos ocultos `.gitignore` e `.env.example`.
2. No Vercel, use **Add New → Project** e importe o repositório. O `vercel.json` já indica o build e a pasta de saída.
3. Em **Environment Variables**, adicione `SUPABASE_URL` e `SUPABASE_PUBLISHABLE_KEY`. Use os valores do botão **Connect** no projeto Supabase existente. A URL é `https://dzfdwbfzkrdxhuqzxwad.supabase.co`. A chave deve começar com `sb_publishable_`.
4. Publique. Use o endereço mostrado pelo Vercel. Se adicionar as variáveis depois, gere um novo deploy para incluí-las no site.
5. No Supabase, em **Authentication → URL Configuration**, coloque a URL publicada com barra final em **Site URL** e também em **Redirect URLs**. Se quiser usar os dois endereços, mantenha o link antigo na lista de redirecionamentos.
6. Para login com Google, adicione a origem do Vercel, sem a barra final, às origens JavaScript autorizadas do cliente OAuth no Google Cloud. A URL de callback OAuth continua sendo a do Supabase.
7. Abra o site e teste o login, o perfil de administrador e a aba Veículos.

A chave publishable é própria para uso no navegador. Use apenas essa chave neste projeto. A pasta `supabase/migrations` contém o esquema para referência e instalações novas. O banco existente já tem essas alterações e pode ser usado diretamente.

## Rodar localmente

Copie `.env.example` para `.env`, preencha a chave pública e use Node.js com suporte a `--env-file`:

```sh
node --env-file=.env build.mjs
python -m http.server 8000 --directory public
```

Abra `http://localhost:8000`. Para testar confirmações e login social nessa origem, inclua `http://localhost:8000/` em **Redirect URLs** do Supabase.
