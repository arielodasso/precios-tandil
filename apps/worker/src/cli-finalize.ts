import { loadConfig } from './lib/config.ts';
import { createDb } from './lib/db.ts';
import { logger } from './lib/logger.ts';
import { refreshAggregates } from './jobs/refresh-aggregates.ts';
import { refreshDailySeries } from './jobs/refresh-daily-series.ts';
import { detectDeals } from './jobs/detect-deals.ts';

const config = loadConfig();
const db = createDb(config.DATABASE_URL);

try {
  logger.info('limpiando run_reports colgados');
  try {
    const fixed = await db
      .updateTable('run_report')
      .set({ status: 'failed' })
      .where('status', '=', 'running')
      .executeTakeFirst();
    logger.info(
      { rowsAffected: Number((fixed as { numUpdatedRows: bigint }).numUpdatedRows) },
      'run_reports arreglados',
    );
  } catch (e) {
    logger.warn({ err: e }, 'No se pudieron limpiar run_reports');
  }

  logger.info('refrescando agregados');
  try {
    const aggResult = await refreshAggregates(db, logger);
    logger.info({ ...aggResult }, 'agregados refrescados');
  } catch (e) {
    logger.warn({ err: e }, 'Demora en refreshAggregates; continuando sync');
  }

  logger.info('refrescando serie diaria');
  try {
    const dsResult = await refreshDailySeries(db, logger);
    logger.info({ ...dsResult }, 'serie diaria refrescada');
  } catch (e) {
    logger.warn({ err: e }, 'Demora en refreshDailySeries; continuando sync');
  }

  logger.info('detectando ofertas');
  try {
    const dealsResult = await detectDeals(db, logger);
    logger.info({ ...dealsResult }, 'oportunidades detectadas');
  } catch (e) {
    logger.warn({ err: e }, 'Demora en detectDeals; continuando sync');
  }
} finally {
  await db.destroy();
}
