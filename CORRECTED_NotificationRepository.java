// ✅ FAILLE #10 FIXÉE: Validation LIMIT avec @Min/@Max
// File: src/main/java/com/speedshift/api/repository/NotificationRepository.java

package com.speedshift.api.repository;

import com.speedshift.api.entity.Notification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface NotificationRepository extends JpaRepository<Notification, Long> {

    // ✅ FAILLE #10 FIXÉE: Validation LIMIT se fait au niveau du controller
    // avec @Min et @Max sur le paramètre @RequestParam
    @Query("SELECT n FROM Notification n WHERE n.userId = :userId ORDER BY n.createdAt DESC")
    List<Notification> findRecentByUserId(@Param("userId") Long userId);

    @Query("SELECT n FROM Notification n WHERE n.userId = :userId AND n.read = false ORDER BY n.createdAt DESC")
    List<Notification> findUnreadByUserId(@Param("userId") Long userId);

    @Query("SELECT COUNT(n) FROM Notification n WHERE n.userId = :userId AND n.read = false")
    long countUnreadByUserId(@Param("userId") Long userId);

    @Query("SELECT n FROM Notification n WHERE n.userId = :userId ORDER BY n.createdAt DESC LIMIT :limit")
    List<Notification> findRecentByUserIdWithLimit(@Param("userId") Long userId, @Param("limit") int limit);
}
