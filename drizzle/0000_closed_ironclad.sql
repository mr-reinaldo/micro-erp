CREATE TABLE `app_configuracoes` (
	`chave` text PRIMARY KEY NOT NULL,
	`valor` text NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tabela` text NOT NULL,
	`registro_id` integer,
	`acao` text NOT NULL,
	`dados_alterados` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `categorias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`tipo` text NOT NULL,
	`cor_hex` text DEFAULT '#64748B',
	`icone` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `clientes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`apelido` text,
	`telefone` text,
	`documento` text,
	`endereco` text,
	`limite_fiado_centavos` integer DEFAULT 0 NOT NULL,
	`observacoes` text,
	`consentimento_lgpd_em` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `contas_pagar` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`fornecedor_id` integer,
	`categoria_id` integer,
	`descricao` text NOT NULL,
	`valor_centavos` integer NOT NULL,
	`status` text DEFAULT 'ABERTO' NOT NULL,
	`data_vencimento` text NOT NULL,
	`data_pagamento` text,
	`recorrente_mensal` integer DEFAULT false NOT NULL,
	`observacoes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`fornecedor_id`) REFERENCES `fornecedores`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `contas_receber` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`cliente_id` integer NOT NULL,
	`registro_venda_id` integer,
	`descricao` text NOT NULL,
	`numero_parcela` integer DEFAULT 1 NOT NULL,
	`total_parcelas` integer DEFAULT 1 NOT NULL,
	`valor_original_centavos` integer NOT NULL,
	`valor_pago_centavos` integer DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'ABERTO' NOT NULL,
	`data_vencimento` text NOT NULL,
	`data_ultimo_pagamento` text,
	`observacoes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`registro_venda_id`) REFERENCES `registros_venda_os`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `fornecedores` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`contato_nome` text,
	`telefone` text,
	`documento` text,
	`chave_pix` text,
	`observacoes` text,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `livro_caixa` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tipo` text NOT NULL,
	`origem` text NOT NULL,
	`descricao` text NOT NULL,
	`meio_pagamento_id` integer NOT NULL,
	`categoria_id` integer,
	`registro_venda_id` integer,
	`conta_receber_id` integer,
	`conta_pagar_id` integer,
	`valor_bruto_centavos` integer NOT NULL,
	`taxa_centavos` integer DEFAULT 0 NOT NULL,
	`valor_liquido_centavos` integer NOT NULL,
	`data_lancamento` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`meio_pagamento_id`) REFERENCES `meios_pagamento`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`registro_venda_id`) REFERENCES `registros_venda_os`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`conta_receber_id`) REFERENCES `contas_receber`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`conta_pagar_id`) REFERENCES `contas_pagar`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `meios_pagamento` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`nome` text NOT NULL,
	`tipo` text NOT NULL,
	`taxa_percentual_bps` integer DEFAULT 0 NOT NULL,
	`taxa_fixa_centavos` integer DEFAULT 0 NOT NULL,
	`prazo_recebimento_dias` integer DEFAULT 0 NOT NULL,
	`permite_parcelamento` integer DEFAULT false NOT NULL,
	`ativo` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text
);
--> statement-breakpoint
CREATE TABLE `movimentacoes_estoque` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`produto_id` integer NOT NULL,
	`fornecedor_id` integer,
	`registro_venda_id` integer,
	`tipo_movimento` text NOT NULL,
	`quantidade` real NOT NULL,
	`saldo_anterior` real NOT NULL,
	`saldo_posterior` real NOT NULL,
	`custo_unitario_centavos` integer DEFAULT 0 NOT NULL,
	`motivo` text,
	`data_movimento` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`fornecedor_id`) REFERENCES `fornecedores`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`registro_venda_id`) REFERENCES `registros_venda_os`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `produtos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`codigo_interno` text,
	`codigo_barras` text,
	`nome` text NOT NULL,
	`descricao` text,
	`categoria_id` integer,
	`fornecedor_padrao_id` integer,
	`unidade_medida` text DEFAULT 'UN' NOT NULL,
	`preco_custo_centavos` integer DEFAULT 0 NOT NULL,
	`preco_venda_centavos` integer NOT NULL,
	`estoque_atual` real DEFAULT 0 NOT NULL,
	`estoque_minimo` real DEFAULT 0 NOT NULL,
	`controlar_estoque` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`fornecedor_padrao_id`) REFERENCES `fornecedores`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `produtos_codigo_interno_unique` ON `produtos` (`codigo_interno`);--> statement-breakpoint
CREATE TABLE `registros_itens` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`registro_id` integer NOT NULL,
	`tipo_item` text NOT NULL,
	`produto_id` integer,
	`servico_id` integer,
	`descricao_snapshot` text NOT NULL,
	`quantidade` real NOT NULL,
	`preco_unitario_centavos` integer NOT NULL,
	`custo_unitario_centavos` integer DEFAULT 0 NOT NULL,
	`desconto_item_centavos` integer DEFAULT 0 NOT NULL,
	`subtotal_centavos` integer NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	FOREIGN KEY (`registro_id`) REFERENCES `registros_venda_os`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`produto_id`) REFERENCES `produtos`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`servico_id`) REFERENCES `servicos`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE TABLE `registros_venda_os` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`codigo_registro` text,
	`tipo_operacao` text NOT NULL,
	`status` text DEFAULT 'CONCLUIDO' NOT NULL,
	`cliente_id` integer,
	`meio_pagamento_id` integer NOT NULL,
	`parcelas` integer DEFAULT 1 NOT NULL,
	`subtotal_centavos` integer DEFAULT 0 NOT NULL,
	`desconto_centavos` integer DEFAULT 0 NOT NULL,
	`acrescimo_centavos` integer DEFAULT 0 NOT NULL,
	`valor_total_centavos` integer DEFAULT 0 NOT NULL,
	`custo_total_centavos` integer DEFAULT 0 NOT NULL,
	`taxa_maquininha_centavos` integer DEFAULT 0 NOT NULL,
	`valor_liquido_centavos` integer DEFAULT 0 NOT NULL,
	`observacoes` text,
	`data_registro` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`cliente_id`) REFERENCES `clientes`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`meio_pagamento_id`) REFERENCES `meios_pagamento`(`id`) ON UPDATE no action ON DELETE restrict
);
--> statement-breakpoint
CREATE UNIQUE INDEX `registros_venda_os_codigo_registro_unique` ON `registros_venda_os` (`codigo_registro`);--> statement-breakpoint
CREATE TABLE `servicos` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`codigo_interno` text,
	`nome` text NOT NULL,
	`descricao` text,
	`categoria_id` integer,
	`valor_padrao_centavos` integer DEFAULT 0 NOT NULL,
	`custo_estimado_centavos` integer DEFAULT 0 NOT NULL,
	`garantia_dias` integer DEFAULT 0 NOT NULL,
	`created_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`updated_at` text DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) NOT NULL,
	`deleted_at` text,
	FOREIGN KEY (`categoria_id`) REFERENCES `categorias`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `servicos_codigo_interno_unique` ON `servicos` (`codigo_interno`);