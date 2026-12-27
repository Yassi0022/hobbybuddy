package com.example.demo.model;
import jakarta.persistence.*;
import java.time.LocalDateTime;
@Entity @Table(name="moderation_audit")
public class ModerationAudit {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="report_id",nullable=false) private Long reportId;
 @Column(name="admin_id",nullable=false) private Long adminId;
 @Column(nullable=false,length=48) private String action;
 @Column(length=500) private String note;
 @Column(name="created_at",nullable=false,updatable=false) private LocalDateTime createdAt=LocalDateTime.now();
 public ModerationAudit(){}
 public ModerationAudit(Long r,Long a,String act,String n){reportId=r;adminId=a;action=act;note=n;}
 public Long getId(){return id;} public Long getReportId(){return reportId;} public Long getAdminId(){return adminId;}
 public String getAction(){return action;} public String getNote(){return note;} public LocalDateTime getCreatedAt(){return createdAt;}
}
