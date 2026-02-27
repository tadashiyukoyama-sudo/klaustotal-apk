# Klaus OS 3.0 Release

Sistema operacional comercial com IA supervisionada.

## Visão 3.0
- Correção do fluxo de orçamento com status **Pendente → Aprovado/Recusado**.
- Memória persistente de conversas com retenção de 30 dias.
- Estrutura modular preparada para expansão multiempresa.
- Logger estruturado para tool calls, erros, envios e falhas de API.

## Arquitetura
```
klaus-3.0/
├── backend/
│   ├── core/
│   ├── tools/
│   ├── whatsapp/
│   ├── memory/
│   ├── pdf/
│   ├── db/
│   └── server.ts
├── frontend/
│   ├── modules/
│   ├── context/
│   └── App.tsx
├── storage/
│   ├── db.json
│   └── templates/
├── .env
├── package.json
└── README.md
```

## Rodando localmente
```bash
npm install
npm run dev
```

## Fluxo de Orçamentos 3.0
1. Cliente solicita.
2. IA executa `add_budget` e grava como **Pendente**.
3. PDF é gerado com os dados do orçamento retornado pela tool.
4. MASTER aprova.
5. Somente após aprovação, fila WhatsApp processa envio.

## Build de release
```bash
npm run release:zip
```
