-- One-off check, NOT a migration (no schema change), and it changes nothing:
-- it only COUNTS submissions on the Sem 5 subjects taken off the site
-- (data/retired-subjects.json): subjects not on the official V Sem B.Tech
-- exam timetable dated 02-12-2026. Their rows are kept, not deleted; this
-- just shows how many there are, per subject and per session.
--
-- Run it on dev, then prod, and share the numbers before deciding anything.
-- Safe to run any number of times.

with retired (semester, branch, subject) as (
  values
    (5, 'auto', 'advanced-engine-technology'),
    (5, 'csft', 'embedded-and-decentralized-finance'),
    (5, 'csft', 'operating-system'),
    (5, 'dse', 'engineering-economics-and-financial-management'),
    (5, 'dse', 'mathematical-foundations-for-data-science-iii'),
    (5, 'dse', 'operations-research'),
    (5, 'dse', 'deep-learning-techniques'),
    (5, 'dse', 'high-performance-computing'),
    (5, 'dse', 'deep-learning-techniques-lab'),
    (5, 'dse', 'high-performance-computing-lab'),
    (5, 'eee', 'distributed-generation-systems'),
    (5, 'industrial', 'technology-management'),
    (5, 'it', 'data-structures-for-databases'),
    (5, 'mech', 'design-for-manufacture-and-assembly'),
    (5, 'mnc', 'database-management-systems'),
    (5, 'mnc', 'software-engineering'),
    (5, 'mnc', 'software-engineering-lab'),
    (5, 'mnc', 'database-management-systems-lab')
)
-- Every retired subject is listed, with 0 when it has no rows.
select r.semester, r.branch, r.subject, s.session, count(s.subject) as rows
from retired r
left join public.submissions s using (semester, branch, subject)
group by 1, 2, 3, 4
order by 1, 2, 3, 4;
