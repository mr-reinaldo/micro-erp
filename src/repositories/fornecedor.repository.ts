import { and, asc, eq, isNull, like, or, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { auditLog, fornecedores } from '@/database/schema';
import type { Fornecedor, NewFornecedor } from '@/database/types';
import { cleanDocument } from '@/utils/document';
import { cleanPhone } from '@/utils/phone';
import { nowISO } from '@/utils/date';

export interface ListarFornecedoresFiltros {
  query?: string;
  limit?: number;
  offset?: number;
}

export class FornecedorRepository {
  constructor(private db: Database) {}

  private async registrarAudit(
    acao: 'INSERT' | 'UPDATE' | 'DELETE' | 'EXPORT',
    registroId: number | null,
    detalhe: Record<string, unknown>,
  ) {
    try {
      await this.db.insert(auditLog).values({
        tabela: 'fornecedores',
        registroId,
        acao,
        dadosAlterados: JSON.stringify(detalhe),
        createdAt: nowISO(),
      });
    } catch {
      // fallback seguro em testes unitários isolados
    }
  }

  async contarAtivos(): Promise<number> {
    const [res] = await this.db
      .select({ total: sql<number>`count(${fornecedores.id})` })
      .from(fornecedores)
      .where(isNull(fornecedores.deletedAt));
    return Number(res?.total ?? 0);
  }

  async listar(filtros: ListarFornecedoresFiltros = {}): Promise<Fornecedor[]> {
    const { query, limit = 100, offset = 0 } = filtros;
    const conditions = [isNull(fornecedores.deletedAt)];

    if (query && query.trim().length > 0) {
      const termo = `%${query.trim()}%`;
      const docLimpo = cleanDocument(query);
      const telLimpo = cleanPhone(query);

      const ors = [
        like(fornecedores.nome, termo),
        like(fornecedores.contatoNome, termo),
        like(fornecedores.chavePix, termo),
      ];
      if (docLimpo.length >= 3) {
        ors.push(like(fornecedores.documento, `%${docLimpo}%`));
      }
      if (telLimpo.length >= 3) {
        ors.push(like(fornecedores.telefone, `%${telLimpo}%`));
      }
      conditions.push(or(...ors)!);
    }

    return this.db
      .select()
      .from(fornecedores)
      .where(and(...conditions))
      .orderBy(asc(fornecedores.nome), asc(fornecedores.id))
      .limit(limit)
      .offset(offset);
  }

  async buscarPorId(id: number): Promise<Fornecedor | null> {
    const [row] = await this.db
      .select()
      .from(fornecedores)
      .where(and(eq(fornecedores.id, id), isNull(fornecedores.deletedAt)))
      .limit(1);
    return row ?? null;
  }

  async criar(dados: NewFornecedor): Promise<Fornecedor> {
    const docLimpo = dados.documento ? cleanDocument(dados.documento) : null;
    const telLimpo = dados.telefone ? cleanPhone(dados.telefone) : null;
    const agora = nowISO();

    const [criado] = await this.db
      .insert(fornecedores)
      .values({
        ...dados,
        nome: dados.nome.trim(),
        contatoNome: dados.contatoNome?.trim() || null,
        documento: docLimpo || null,
        telefone: telLimpo || null,
        chavePix: dados.chavePix?.trim() || null,
        observacoes: dados.observacoes?.trim() || null,
        createdAt: agora,
        updatedAt: agora,
      })
      .returning();

    await this.registrarAudit('INSERT', criado.id, {
      possuiDocumento: Boolean(docLimpo),
      possuiTelefone: Boolean(telLimpo),
    });

    return criado;
  }

  async atualizar(id: number, dados: Partial<NewFornecedor>): Promise<Fornecedor | null> {
    const payload: Partial<NewFornecedor> = {
      ...dados,
      updatedAt: nowISO(),
    };

    if (dados.nome !== undefined) {
      payload.nome = dados.nome.trim();
    }
    if (dados.documento !== undefined) {
      payload.documento = dados.documento ? cleanDocument(dados.documento) : null;
    }
    if (dados.telefone !== undefined) {
      payload.telefone = dados.telefone ? cleanPhone(dados.telefone) : null;
    }

    const [atualizado] = await this.db
      .update(fornecedores)
      .set(payload)
      .where(and(eq(fornecedores.id, id), isNull(fornecedores.deletedAt)))
      .returning();

    if (atualizado) {
      await this.registrarAudit('UPDATE', id, {
        camposAtualizados: Object.keys(dados),
      });
    }

    return atualizado ?? null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.db
      .update(fornecedores)
      .set({
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(and(eq(fornecedores.id, id), isNull(fornecedores.deletedAt)))
      .returning({ id: fornecedores.id });

    if (res.length > 0) {
      await this.registrarAudit('DELETE', id, { tipo: 'soft_delete' });
    }

    return res.length > 0;
  }
}
