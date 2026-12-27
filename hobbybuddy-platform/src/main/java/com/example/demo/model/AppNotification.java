package com.example.demo.model;
import jakarta.persistence.*;
import java.time.LocalDateTime;
/** In-app notification. dedupKey makes every automation idempotent. */
@Entity @Table(name="app_notifications")
public class AppNotification {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="user_id",nullable=false) private Long userId;
 @Column(nullable=false,length=48) private String type;
 @Column(nullable=false,length=160) private String title;
 @Column(length=600) private String body;
 @Column(length=300) private String link;
 @Column(name="dedup_key",nullable=false,unique=true,length=200) private String dedupKey;
 @Column(name="read_at") private LocalDateTime readAt;
 @Column(name="created_at",nullable=false,updatable=false) private LocalDateTime createdAt=LocalDateTime.now();
 public AppNotification(){}
 public AppNotification(Long u,String t,String ti,String b,String l,String d){userId=u;type=t;title=ti;body=b;link=l;dedupKey=d;}
 public Long getId(){return id;} public Long getUserId(){return userId;} public String getType(){return type;}
 public String getTitle(){return title;} public String getBody(){return body;} public String getLink(){return link;}
 public LocalDateTime getReadAt(){return readAt;} public void setReadAt(LocalDateTime r){readAt=r;}
 public LocalDateTime getCreatedAt(){return createdAt;}
}
