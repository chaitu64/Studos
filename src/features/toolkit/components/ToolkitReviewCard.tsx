import React, { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Colors, BorderRadius, Typography } from '../../../constants/theme';
import type { ToolReview } from '../models';

export function ToolkitReviewCard({ review, onMenu }: { review: ToolReview; onMenu: () => void }) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const initials = review.author_name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase() || '?';
  const date = new Date(review.created_at);
  const dateLabel = Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString();
  return <View style={styles.card}>
    <View style={styles.head}>
      {review.author_avatar_url && !avatarFailed ? <Image source={{ uri: review.author_avatar_url }} style={styles.avatar} onError={() => setAvatarFailed(true)} /> : <View style={styles.avatarFallback}><Text style={styles.initials}>{initials}</Text></View>}
      <View style={styles.author}><Text numberOfLines={1} style={styles.name}>{review.is_mine ? 'You' : review.author_name}</Text>{dateLabel ? <Text style={styles.date}>{dateLabel}</Text> : null}</View>
      <Pressable accessibilityRole="button" accessibilityLabel={review.is_mine ? 'Review options' : 'Report review'} onPress={onMenu} hitSlop={8} style={styles.menu}><Ionicons name="ellipsis-horizontal" size={18} color={Colors.textMuted}/></Pressable>
    </View>
    <View style={styles.stars}>{[1,2,3,4,5].map((star)=><Ionicons key={star} name={star<=review.rating?'star':'star-outline'} size={14} color={Colors.warning}/>)}</View>
    {review.review_text.trim() ? <Text style={styles.review}>{review.review_text.trim()}</Text> : null}
    {review.use_case?.trim() ? <Text style={styles.useCase}>Used for: {review.use_case.trim()}</Text> : null}
  </View>;
}
const styles=StyleSheet.create({card:{padding:14,gap:9,borderRadius:BorderRadius.md,borderWidth:1,borderColor:Colors.border,backgroundColor:Colors.surface},head:{flexDirection:'row',alignItems:'center',gap:10},avatar:{width:36,height:36,borderRadius:18,backgroundColor:Colors.surfaceHighlight},avatarFallback:{width:36,height:36,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:Colors.surfaceHighlight},initials:{color:Colors.primary,fontSize:12,fontWeight:Typography.bold},author:{flex:1,minWidth:0,gap:2},name:{color:Colors.textPrimary,fontSize:12,fontWeight:Typography.semiBold},date:{color:Colors.textMuted,fontSize:10},menu:{width:34,height:34,alignItems:'center',justifyContent:'center'},stars:{flexDirection:'row',gap:2},review:{color:Colors.textSecondary,fontSize:12,lineHeight:18},useCase:{color:Colors.textMuted,fontSize:11,lineHeight:16}});
