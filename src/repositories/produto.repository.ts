import { eq, and, isNull, like, or, asc, lte, gt, sql } from 'drizzle-orm';
import type { Database } from '@/database';
import { produtos, categorias } from '@/database/schema';
import type { Produto, NewProduto } from '@/database/types';
import { nowISO } from '@/utils/date';
import { calcularMargemLucroBps } from '@/utils/currency';

export interface ListarProdutosFiltros {
  categoriaId?: number;
  query?: string;
  nivelEstoque?: 'TODOS' | 'CRITICO' | 'ZERADO';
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
    const { categoriaId, query, nivelEstoque = 'TODOS', limit = 50, offset = 0 } = filtros;

    const conditions = [isNull(produtos.deletedAt)];

    if (categoriaId) {
      conditions.push(eq(produtos.categoriaId, categoriaId));
    }

    if (nivelEstoque === 'CRITICO') {
      conditions.push(
        eq(produtos.controlarEstoque, true),
        gt(produtos.estoqueAtual, 0),
        lte(produtos.estoqueAtual, produtos.estoqueMinimo),
      );
    } else if (nivelEstoque === 'ZERADO') {
      conditions.push(eq(produtos.controlarEstoque, true), lte(produtos.estoqueAtual, 0));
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
   * Contagem exata via SQL sem hidratação de objetos (escala para dezenas de milhares de itens).
   */
  async obterContagemEstoque(): Promise<{
    totalAtivos: number;
    qtdCriticos: number;
    qtdZerados: number;
  }> {
    const [res] = await this.db
      .select({
        totalAtivos: sql<number>`count(${produtos.id})`,
        qtdCriticos: sql<number>`coalesce(sum(case when ${produtos.controlarEstoque} = 1 and ${produtos.estoqueAtual} > 0 and ${produtos.estoqueAtual} <= ${produtos.estoqueMinimo} then 1 else 0 end), 0)`,
        qtdZerados: sql<number>`coalesce(sum(case when ${produtos.controlarEstoque} = 1 and ${produtos.estoqueAtual} <= 0 then 1 else 0 end), 0)`,
      })
      .from(produtos)
      .where(isNull(produtos.deletedAt));

    return {
      totalAtivos: Number(res?.totalAtivos ?? 0),
      qtdCriticos: Number(res?.qtdCriticos ?? 0),
      qtdZerados: Number(res?.qtdZerados ?? 0),
    };
  }

  /**
   * Lista produtos críticos consumindo diretamente a SQL View `vw_estoque_critico` definida no schema.sql.
   */
  async listarEstoqueCriticoViaView(limit = 100): Promise<{
    id: number;
    codigoInterno: string | null;
    codigoBarras: string | null;
    nome: string;
    unidadeMedida: string;
    estoqueAtual: number;
    estoqueMinimo: number;
    precoCustoCentavos: number;
    precoVendaCentavos: number;
  }[]> {
    const rows = await this.db.all<{
      id: number;
      codigo_interno: string | null;
      codigo_barras: string | null;
      nome: string;
      unidade_medida: string;
      estoque_atual: number;
      estoque_minimo: number;
      preco_custo_centavos: number;
      preco_venda_centavos: number;
    }>(sql`SELECT id, codigo_interno, codigo_barras, nome, unidade_medida, estoque_atual, estoque_minimo, preco_custo_centavos, preco_venda_centavos FROM vw_estoque_critico LIMIT ${limit}`);

    return rows.map((r) => ({
      id: Number(r.id),
      codigoInterno: r.codigo_interno,
      codigoBarras: r.codigo_barras,
      nome: r.nome,
      unidadeMedida: r.unidade_medida,
      estoqueAtual: Number(r.estoque_atual),
      estoqueMinimo: Number(r.estoque_minimo),
      precoCustoCentavos: Number(r.preco_custo_centavos),
      precoVendaCentavos: Number(r.preco_venda_centavos),
    }));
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
