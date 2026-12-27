package com.example.demo.model;
import jakarta.persistence.*;
import java.time.LocalDateTime;
/** One row per automation email actually sent: dedup + frequency cap source. */
@Entity @Table(name="automation_log")
public class AutomationLog {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="user_id",nullable=false) private Long userId;
 @Column(nullable=false,length=48) private String kind;
 @Column(name="dedup_key",nullable=false,unique=true,length=200) private String dedupKey;
 @Column(name="sent_at",nullable=false,updatable=false) private LocalDateTime sentAt=LocalDateTime.now();
 public AutomationLog(){}
 public AutomationLog(Long u,String k,String d){userId=u;kind=k;dedupKey=d;}
 public Long getId(){return id;} public LocalDateTime getSentAt(){return sentAt;}
}
