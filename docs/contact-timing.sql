-- Read-only. Each tenant has its own launch boundary. All times are minutes.
WITH events AS (
 SELECT tenant,ndr,min(at) FILTER(WHERE event='NDR_RECEIVED') AS imported,
 min(at) FILTER(WHERE event='contacted') AS greeted
 FROM public.timeline WHERE event IN ('NDR_RECEIVED','contacted') GROUP BY tenant,ndr
), times AS (
 SELECT attempted, imported,greeted,min(imported) OVER(PARTITION BY f.tenant) AS launch,
 c.state,extract(epoch FROM (greeted-attempted))/60 AS minutes
 FROM public.failures f LEFT JOIN events USING(tenant,ndr)
 LEFT JOIN public.chats c USING(tenant,ndr)
 JOIN public.tenants t ON t.id=f.tenant WHERE NOT t.evaluation AND NOT t.archived
), cohorts AS (
 SELECT *,CASE WHEN launch IS NULL THEN 'Unknown' WHEN attempted<launch THEN 'Startup backlog' ELSE 'Since first import' END AS cohort
 FROM times
)
SELECT coalesce(cohort,'All failures') AS period,count(*) AS failures,
 count(*) FILTER(WHERE minutes BETWEEN 0 AND 30) AS within_30m,
 count(*) FILTER(WHERE minutes>30) AS late,
 count(*) FILTER(WHERE minutes<0) AS negative_delay,
 count(*) FILTER(WHERE greeted IS NULL) AS no_greeting,
 count(*) FILTER(WHERE state IS NULL AND attempted<now()-interval '30 minutes') AS overdue_unopened,
 round((percentile_cont(.5) WITHIN GROUP(ORDER BY extract(epoch FROM (imported-attempted))/60))::numeric,2) AS median_before_import,
 round((percentile_cont(.5) WITHIN GROUP(ORDER BY extract(epoch FROM (greeted-imported))/60))::numeric,2) AS median_after_import
FROM cohorts GROUP BY ROLLUP(cohort);
