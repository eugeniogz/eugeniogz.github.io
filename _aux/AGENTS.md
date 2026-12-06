# Diretrizes e Regras de Desenvolvimento do Projeto Wingene

> **Nota:** As diretrizes principais do repositório ficam na raiz em [`../AGENTS.md`](../AGENTS.md). Este arquivo mantém a referência sincronizada para sessões iniciadas dentro de `_aux/`.

## Gerenciamento de Tags, Metadados e Pré-Commit
1. **Automação Pré-Commit (Obrigatória)**: Antes de qualquer `git commit` ou `git push`, o agente **Antigravity** deve ler e executar integralmente o procedimento em [`_aux/sync_json_from_index.md`](./sync_json_from_index.md) (que substitui a execução manual de `node _aux/sync_json_from_index.js`).
2. **Lógica de Tags e Descrições**: Seguir rigorosamente as diretivas editoriais de `_aux/sync_json_from_index.md` (e a taxonomia master de `_aux/refatorar_todas_as_tags.js`).
3. **Limite Global**: O catálogo de tags do site deve ser mantido denso e coeso, com o limite máximo de **36 tags únicas** no total.
4. **Normalização**: Variações de palavras devem seguir a convenção de capitalização padrão (ex.: `"Vida"`, `"Atenção"`, `"Decisões"`, `"Valores"`, `"Imperfeições"`, `"Sistema GENE"`, `"Método VIDA"`, `"Futuro Ancestral"`).
