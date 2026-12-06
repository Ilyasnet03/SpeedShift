package com.speedshift.api.repository;

import com.speedshift.api.dto.AdminDtos.SiteVisitSummary;
import com.speedshift.api.entity.SiteVisit;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface SiteVisitRepository extends JpaRepository<SiteVisit, Long> {

    @Query("""
        select new com.speedshift.api.dto.AdminDtos$SiteVisitSummary(
            v.id, v.visitorId, u.id, u.firstName, u.lastName, u.email, v.path, v.userAgent, v.visitedAt)
        from SiteVisit v left join User u on u.id = v.userId
        order by v.visitedAt desc
        """)
    List<SiteVisitSummary> findRecent(Pageable pageable);

    @Query("SELECT COUNT(DISTINCT v.visitorId) FROM SiteVisit v WHERE v.visitedAt >= :startDate AND v.visitedAt < :endDate")
    long countUniqueVisitors(@Param("startDate") LocalDateTime startDate, @Param("endDate") LocalDateTime endDate);

    @Query("SELECT COUNT(DISTINCT v.visitorId) FROM SiteVisit v")
    long countAllUniqueVisitors();

    @Query(value = """
        SELECT daily.visit_date,
               COUNT(*) AS visitor_count,
               SUM(daily.is_registered) AS registered_visitors,
               SUM(1 - daily.is_registered) AS anonymous_visitors
        FROM (
            SELECT CAST(v.visited_at AS DATE) AS visit_date,
                   v.visitor_id,
                   MAX(CASE WHEN v.user_id IS NULL THEN 0 ELSE 1 END) AS is_registered
            FROM site_visits v
            WHERE v.visited_at >= :startDate AND v.visited_at < :endDate
            GROUP BY CAST(v.visited_at AS DATE), v.visitor_id
        ) daily
        GROUP BY daily.visit_date
        ORDER BY daily.visit_date
        """, nativeQuery = true)
    List<Object[]> countVisitorsByDay(@Param("startDate") LocalDateTime startDate, @Param("endDate") LocalDateTime endDate);

    @Modifying
    @Transactional
    @Query("delete from SiteVisit v where v.visitedAt < :before")
    int deleteOlderThan(@Param("before") LocalDateTime before);
}
