package com.speedshift.api.repository;

import com.speedshift.api.entity.RentalVehicle;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Query;
import java.util.List;

public interface RentalVehicleRepository extends JpaRepository<RentalVehicle, Long>, JpaSpecificationExecutor<RentalVehicle> {
    @Override
    @EntityGraph(attributePaths = {"agency", "agency.owner"})
    List<RentalVehicle> findAll();

    List<RentalVehicle> findByAgencyOwnerIdOrderByCreatedAtDesc(Long ownerId);
    long countByAgencyOwnerId(Long ownerId);

    /** Lignes [agencyId, nombre de véhicules disponibles]. */
    @Query("select v.agency.id, count(v) from RentalVehicle v where v.status = com.speedshift.api.entity.RentalVehicle.Status.ACTIVE group by v.agency.id")
    List<Object[]> countActiveByAgency();
}
