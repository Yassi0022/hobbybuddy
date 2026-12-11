package com.example.demo.repository;

import com.example.demo.model.InviteToken;
import com.example.demo.model.User;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface InviteTokenRepository extends JpaRepository<InviteToken, Long> {

    Optional<InviteToken> findByTokenHash(String tokenHash);

    long countByInviter(User inviter);

    long countByInviterAndUsed(User inviter, boolean used);
}
