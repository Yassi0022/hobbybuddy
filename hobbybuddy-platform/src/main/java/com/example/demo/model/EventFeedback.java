package com.example.demo.model;
import jakarta.persistence.*;
import java.time.LocalDateTime;
/** One-tap post-event feedback, qualitative only (great|ok|not_for_me). */
@Entity @Table(name="event_feedback",uniqueConstraints=@UniqueConstraint(columnNames={"event_id","user_id"}))
public class EventFeedback {
 @Id @GeneratedValue(strategy=GenerationType.IDENTITY) private Long id;
 @Column(name="event_id",nullable=false) private Long eventId;
 @Column(name="user_id",nullable=false) private Long userId;
 @Column(nullable=false,length=24) private String rating;
 @Column(name="created_at",nullable=false,updatable=false) private LocalDateTime createdAt=LocalDateTime.now();
 public EventFeedback(){}
 public EventFeedback(Long e,Long u,String r){eventId=e;userId=u;rating=r;}
 public Long getId(){return id;} public String getRating(){return rating;} public void setRating(String r){rating=r;}
}
