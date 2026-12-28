package com.speedshift.api.repository;

import com.speedshift.api.entity.RentalEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;

public interface RentalEventRepository extends JpaRepository<RentalEvent, Long> {

    /** Vrai si l'utilisateur a contacté l'agence depuis SpeedShift (ouvre le droit de laisser un avis). */
    boolean existsByUserIdAndAgencyIdAndTypeIn(Long userId, Long agencyId, java.util.Collection<RentalEvent.Type> types);

    /** Lignes [type, nombre] pour une agence depuis {@code since}. */
    @Query("select e.type, count(e) from RentalEvent e where e.agencyId = :agencyId and e.createdAt >= :since group by e.type")
    List<Object[]> countByType(@Param("agencyId") Long agencyId, @Param("since") LocalDateTime since);

    /** Lignes [vehicleId, type, nombre] pour une agence depuis {@code since}. */
    @Query("select e.vehicleId, e.type, count(e) from RentalEvent e where e.agencyId = :agencyId and e.createdAt >= :since group by e.vehicleId, e.type")
    List<Object[]> countByVehicleAndType(@Param("agencyId") Long agencyId, @Param("since") LocalDateTime since);

    /** Lignes [jour, nombre] des fiches vues, pour la courbe du tableau de bord. */
    @Query(value = "select cast(created_at as date) as day, count(*) from rental_events where agency_id = :agencyId and type = 'VIEW' and created_at >= :since group by day order by day", nativeQuery = true)
    List<Object[]> dailyViews(@Param("agencyId") Long agencyId, @Param("since") LocalDateTime since);
}
