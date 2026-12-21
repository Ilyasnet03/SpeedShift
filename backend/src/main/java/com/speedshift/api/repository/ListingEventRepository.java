package com.speedshift.api.repository;

import com.speedshift.api.entity.ListingEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

@Repository
public interface ListingEventRepository extends JpaRepository<ListingEvent, Long> {

    long countByListingIdAndEventType(Long listingId, String eventType);

    @Query("select e.listingId, e.eventType, count(e) from ListingEvent e where e.listingId in :ids group by e.listingId, e.eventType")
    List<Object[]> countByListingAndType(@Param("ids") Collection<Long> ids);

    List<ListingEvent> findByCreatedAtAfter(LocalDateTime since);

    @Query("select e.eventType, count(e) from ListingEvent e where e.listingId in :ids and e.createdAt >= :from and e.createdAt < :to group by e.eventType")
    List<Object[]> countByTypeBetween(@Param("ids") Collection<Long> ids, @Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
