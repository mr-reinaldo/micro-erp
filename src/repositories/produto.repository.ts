import { eq, and, isNull, like, or, asc, lte } from 'drizzle-orm';
import type { Database } from '@/database';
import { produtos, categorias } from '@/database/schema';
import type { Produto, NewProduto } from '@/database/types';
import { nowISO } from '@/utils/date';
import { calcularMargemLucroBps } from '@/utils/currency';

export interface ListarProdutosFiltros {
  categoriaId?: number;
  query?: string;
  limit?: number;
  offset?: number;
}

export interface ProdutoComCategoria extends Produto {
  categoriaNome?: string | null;
  margemLucroBps: number;
}

export class ProdutoRepository {
  constructor(private db: Database) {}

  async listar(filtros: ListarProdutosFiltros = {}): Promise<ProdutoComCategoria[]> {
    const { categoriaId, query, limit = 50, offset = 0 } = filtros;

    const conditions = [isNull(produtos.deletedAt)];

    if (categoriaId) {
      conditions.push(eq(produtos.categoriaId, categoriaId));
    }

    if (query && query.trim().length > 0) {
      const termo = `%${query.trim()}%`;
      conditions.push(
        or(
          like(produtos.nome, termo),
          like(produtos.codigoInterno, termo),
          like(produtos.codigoBarras, termo),
        )!,
      );
    }

    const rows = await this.db
      .select({
        produto: produtos,
        categoriaNome: categorias.nome,
      })
      .from(produtos)
      .leftJoin(categorias, eq(produtos.categoriaId, categorias.id))
      .where(and(...conditions))
      .orderBy(asc(produtos.nome))
      .limit(limit)
      .offset(offset);

    return rows.map((r) => ({
      ...r.produto,
      categoriaNome: r.categoriaNome,
      margemLucroBps: calcularMargemLucroBps(
        r.produto.precoCustoCentavos,
        r.produto.precoVendaCentavos,
      ),
    }));
  }

  async buscarPorId(id: number): Promise<ProdutoComCategoria | null> {
    const [row] = await this.db
      .select({
        produto: produtos,
        categoriaNome: categorias.nome,
      })
      .from(produtos)
      .leftJoin(categorias, eq(produtos.categoriaId, categorias.id))
      .where(and(eq(produtos.id, id), isNull(produtos.deletedAt)))
      .limit(1);

    if (!row) return null;

    return {
      ...row.produto,
      categoriaNome: row.categoriaNome,
      margemLucroBps: calcularMargemLucroBps(
        row.produto.precoCustoCentavos,
        row.produto.precoVendaCentavos,
      ),
    };
  }

  async buscarPorCodigoOuBarras(termo: string): Promise<ProdutoComCategoria | null> {
    const limpo = termo.trim();
    if (!limpo) return null;

    const [row] = await this.db
      .select({
        produto: produtos,
        categoriaNome: categorias.nome,
      })
      .from(produtos)
      .leftJoin(categorias, eq(produtos.categoriaId, categorias.id))
      .where(
        and(
          or(eq(produtos.codigoInterno, limpo), eq(produtos.codigoBarras, limpo)),
          isNull(produtos.deletedAt),
        ),
      )
      .limit(1);

    if (!row) return null;

    return {
      ...row.produto,
      categoriaNome: row.categoriaNome,
      margemLucroBps: calcularMargemLucroBps(
        row.produto.precoCustoCentavos,
        row.produto.precoVendaCentavos,
      ),
    };
  }

  async criar(dados: NewProduto): Promise<Produto> {
    const [novo] = await this.db
      .insert(produtos)
      .values({
        ...dados,
        createdAt: nowISO(),
        updatedAt: nowISO(),
      })
      .returning();

    return novo;
  }

  async atualizar(id: number, dados: Partial<NewProduto>): Promise<Produto | null> {
    const [atualizado] = await this.db
      .update(produtos)
      .set({
        ...dados,
        updatedAt: nowISO(),
      })
      .where(and(eq(produtos.id, id), isNull(produtos.deletedAt)))
      .returning();

    return atualizado ?? null;
  }

  async softDelete(id: number): Promise<boolean> {
    const res = await this.db
      .update(produtos)
      .set({
        deletedAt: nowISO(),
        updatedAt: nowISO(),
      })
      .where(and(eq(produtos.id, id), isNull(produtos.deletedAt)))
      .returning({ id: produtos.id });

    return res.length > 0;
  }

  /**
   * Lista todos os produtos ativos com estoque atual igual ou abaixo do estoque mínimo.
   */
  async listarEstoqueCritico(): Promise<Produto[]> {
    return this.db
      .select()
      .from(produtos)
      .where(
        and(
          eq(produtos.controlarEstoque, true),
          isNull(produtos.deletedAt),
          lte(produtos.estoqueAtual, produtos.estoqueMinimo),
        ),
      )
      .orderBy(asc(produtos.nome));
  }
}
